import { ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/app/theme/theme';
import { mf1DroneApi, uploadDroneEvidence } from '../api/mf1DroneApi';
import { extractImageText } from '../utils/imageOcr';
import InspectorDroneRegistrationPage from './InspectorDroneRegistrationPage';

vi.mock('../utils/imageOcr', () => ({
  extractImageText: vi.fn().mockResolvedValue(''),
}));

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({ locale: 'en', setLocale: vi.fn(), t: (s: string) => s }),
}));

vi.mock('@/features/auth/store/authStore', () => ({
  useAuthStore: (selector: (state: { roles: string[] }) => unknown) =>
    selector({ roles: ['INSPECTOR'] }),
}));

vi.mock('../api/droneDocumentConfigApi', () => ({
  droneDocumentConfigApi: {
    list: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../api/droneFeatureConfigApi', () => ({
  droneFeatureConfigApi: {
    list: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../api/mf1DroneApi', () => ({
  mf1DroneApi: {
    mine: vi.fn().mockResolvedValue([]),
    drones: vi.fn().mockResolvedValue([]),
    submit: vi.fn(),
    resubmit: vi.fn(),
    updateMyDroneServiceability: vi.fn(),
    deleteMyDrone: vi.fn(),
    evidence: vi.fn().mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' })),
    presets: vi.fn().mockResolvedValue([
      {
        id: 'dji-m350-rtk',
        model: 'DJI Matrice 350 RTK',
        manufacturer: 'DJI',
        mtowKg: 9.2,
        maxFlightTimeMinutes: 55,
        maxWindResistanceMps: 12,
        maxAltitudeMeters: 7000,
        opticalZoomLevel: '23',
        cameraSensor: 'Zenmuse H20T / H30T (48 MP)',
        features: ['RTK_POSITIONING', 'THERMAL_CAMERA'],
      },
    ]),
    extractSpecs: vi.fn(),
  },
  uploadDroneEvidence: vi.fn(),
}));

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <MemoryRouter>
          <InspectorDroneRegistrationPage />
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const originalCreateObjectUrl = URL.createObjectURL;
const originalRevokeObjectUrl = URL.revokeObjectURL;

describe('InspectorDroneRegistrationPage auto-fill & presets', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });

  it('auto-fills fields when scanning a registration photo/PDF and lets Inspector verify edits', async () => {
    vi.mocked(mf1DroneApi.extractSpecs).mockResolvedValue({
      model: 'DJI Matrice 300 RTK',
      manufacturer: 'DJI',
      serialNumber: '1581F4B0C2301001',
      registrationNumber: 'DK-2026-00892',
      registrationExpiresAt: '2020-12-31',
      mtowKg: 6.3,
      maxFlightTimeMinutes: 55,
      maxWindResistanceMps: 15,
      maxAltitudeMeters: 7000,
      opticalZoomLevel: '23',
      cameraSensor: 'Zenmuse H20T (20 MP)',
      features: ['RTK_POSITIONING'],
      visionEnabled: true,
      extractionSource: 'VISION_AND_PRESET',
      matchedPresetModel: 'DJI Matrice 300 RTK',
      suggestedFields: ['droneName', 'serialNumber', 'registrationNumber', 'registrationExpiresAt'],
      notices: [],
    });

    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: /Register New Drone/i })[0]!);
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).queryByRole('button', { name: /Scan Photo \/ PDF/i })).toBeNull();

    const regInput = within(dialog).getByTestId('doc-input-REGISTRATION') as HTMLInputElement;
    const sampleFile = new File(['%PDF-1.4'], 'uav-reg.pdf', { type: 'application/pdf' });
    fireEvent.change(regInput, { target: { files: [sampleFile] } });

    await waitFor(() => {
      expect(mf1DroneApi.extractSpecs).toHaveBeenCalledWith(sampleFile, '');
    });

    expect((within(dialog).getByLabelText(/Drone Model/i) as HTMLInputElement).value).toBe(
      'DJI Matrice 300 RTK',
    );
    expect((within(dialog).getByLabelText(/Airframe Serial Number/i) as HTMLInputElement).value).toBe(
      '1581F4B0C2301001',
    );
    expect((within(dialog).getByLabelText(/UAV Registration Number/i) as HTMLInputElement).value).toBe(
      'DK-2026-00892',
    );
    const expiry = within(dialog).getByLabelText(/Registration Expiry/i) as HTMLInputElement;
    expect(expiry.value).toBe('2020-12-31');
    expect(expiry.validity.rangeUnderflow).toBe(true);
    expect(within(dialog).getByText('Registration expiry date must be after today.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit Application' }));
    expect(mf1DroneApi.submit).not.toHaveBeenCalled();

    fireEvent.change(expiry, { target: { value: expiry.min } });
    expect(expiry.validity.rangeUnderflow).toBe(false);
    expect(within(dialog).queryByText('Registration expiry date must be after today.')).toBeNull();
    expect(within(dialog).queryByText(/Auto-filled 4 field/i)).toBeNull();

    fireEvent.change(within(dialog).getByLabelText(/Airframe Serial Number/i), {
      target: { value: '1581F4B0C2301009' },
    });
    expect(within(dialog).queryByText(/verify 0\/O, 1\/I characters/i)).toBeNull();
  });

  it('runs browser OCR for uploaded photos and forwards recognized text to backend without preset dropdown', async () => {
    vi.mocked(extractImageText).mockResolvedValueOnce(
      'Drone Model: DJI Matrice 350 RTK\nSerial Number: 1581F4B0C2301099',
    );
    vi.mocked(mf1DroneApi.extractSpecs).mockResolvedValue({
      model: 'DJI Matrice 350 RTK',
      manufacturer: 'DJI',
      serialNumber: '1581F4B0C2301099',
      registrationNumber: null,
      registrationExpiresAt: null,
      mtowKg: 9.2,
      maxFlightTimeMinutes: 55,
      maxWindResistanceMps: 12,
      maxAltitudeMeters: 7000,
      opticalZoomLevel: '23',
      cameraSensor: 'Zenmuse H20T / H30T (48 MP)',
      features: ['RTK_POSITIONING', 'THERMAL_CAMERA'],
      visionEnabled: false,
      extractionSource: 'OCR_TEXT_AND_PRESET',
      matchedPresetModel: 'DJI Matrice 350 RTK',
      suggestedFields: ['droneName', 'manufacturer', 'serialNumber', 'mtowKg'],
      notices: [],
    });

    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: /Register New Drone/i })[0]!);
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).queryByLabelText(/Pick a known airframe preset/i)).toBeNull();

    const techSpecsInput = within(dialog).getByTestId('doc-input-TECH_SPECS') as HTMLInputElement;
    const photo = new File(['png-bytes'], 'photo.png', { type: 'image/png' });
    fireEvent.change(techSpecsInput, { target: { files: [photo] } });

    await waitFor(() => {
      expect(extractImageText).toHaveBeenCalledWith(photo);
      expect(mf1DroneApi.extractSpecs).toHaveBeenCalledWith(
        photo,
        'Drone Model: DJI Matrice 350 RTK\nSerial Number: 1581F4B0C2301099',
      );
    });

    expect((within(dialog).getByLabelText(/Drone Model/i) as HTMLInputElement).value).toBe(
      'DJI Matrice 350 RTK',
    );
    expect((within(dialog).getByLabelText(/Airframe Serial Number/i) as HTMLInputElement).value).toBe(
      '1581F4B0C2301099',
    );
    expect((within(dialog).getByLabelText(/Max Takeoff Weight/i) as HTMLInputElement).value).toBe(
      '9.2',
    );
  });

  it('extracts DOCX specs from Technical Specs card and renders validation warnings', async () => {
    vi.mocked(mf1DroneApi.extractSpecs).mockResolvedValue({
      model: 'DJI Matrice 350 RTK',
      manufacturer: 'DJI',
      serialNumber: '1581F555DOCX01',
      registrationNumber: 'VN-UAV-2026',
      registrationExpiresAt: '2020-12-31',
      mtowKg: 25,
      maxFlightTimeMinutes: 55,
      maxWindResistanceMps: 12,
      maxAltitudeMeters: 7000,
      opticalZoomLevel: '23',
      cameraSensor: 'Zenmuse H20T',
      features: ['RTK_POSITIONING'],
      visionEnabled: false,
      extractionSource: 'DOCX_TEXT_AND_PRESET',
      matchedPresetModel: 'DJI Matrice 350 RTK',
      suggestedFields: ['droneName', 'serialNumber', 'registrationNumber'],
      notices: [],
      validationWarnings: ['DOCUMENT_EXPIRED', 'MTOW_MISMATCH_WITH_MODEL_PRESET'],
      documentExpired: true,
    });

    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: /Register New Drone/i })[0]!);
    const dialog = await screen.findByRole('dialog');

    const techSpecsInput = within(dialog).getByTestId('doc-input-TECH_SPECS') as HTMLInputElement;
    const docx = new File(['PK\u0003\u0004'], 'specs.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    fireEvent.change(techSpecsInput, { target: { files: [docx] } });

    await waitFor(() => {
      expect(mf1DroneApi.extractSpecs).toHaveBeenCalledWith(docx, '');
    });

    expect(within(dialog).getByText('Registration in document is expired.')).toBeTruthy();
    expect(within(dialog).getByText('Extracted MTOW differs from model baseline.')).toBeTruthy();
  });

  it('uploads the attached Technical Specs file on submit and includes it in documentFiles', async () => {
    URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-preview');
    URL.revokeObjectURL = vi.fn();
    vi.mocked(uploadDroneEvidence).mockImplementation(async (_, type) => `uploaded/${type}/key.pdf`);
    vi.mocked(mf1DroneApi.submit).mockResolvedValueOnce({
      id: 'submitted-1',
      serialNumber: 'SN-UPLOAD-1',
      model: 'DJI Matrice 350 RTK',
      manufacturer: 'DJI',
      registrationNumber: 'VN-UAV-999',
      registrationExpiresAt: '2099-12-31T00:00:00Z',
      registrationFileKey: 'uploaded/REGISTRATION/key.pdf',
      ownershipFileKey: 'uploaded/OWNERSHIP/key.pdf',
      documentFiles: {
        REGISTRATION: 'uploaded/REGISTRATION/key.pdf',
        OWNERSHIP: 'uploaded/OWNERSHIP/key.pdf',
        TECH_SPECS: 'uploaded/TECH_SPECS/key.pdf',
      },
      imageFileKeys: ['uploaded/DRONE_IMAGE/key.pdf'],
      status: 'PENDING',
      reviewNote: null,
      droneId: null,
      createdAt: '2026-12-24T00:00:00Z',
    });
    vi.mocked(mf1DroneApi.extractSpecs).mockResolvedValue({
      model: 'DJI Matrice 350 RTK',
      manufacturer: 'DJI',
      serialNumber: 'SN-UPLOAD-1',
      registrationNumber: 'VN-UAV-999',
      registrationExpiresAt: '2099-12-31',
      mtowKg: 9.2,
      maxFlightTimeMinutes: 55,
      maxWindResistanceMps: 12,
      maxAltitudeMeters: 7000,
      opticalZoomLevel: '23',
      cameraSensor: 'Zenmuse H20T',
      features: ['RTK_POSITIONING'],
      visionEnabled: false,
      extractionSource: 'DOCX_TEXT_AND_PRESET',
      matchedPresetModel: 'DJI Matrice 350 RTK',
      suggestedFields: [],
      notices: [],
    });

    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: /Register New Drone/i })[0]!);
    const dialog = await screen.findByRole('dialog');

    const regFile = new File(['%PDF-1.4'], 'reg.pdf', { type: 'application/pdf' });
    const ownFile = new File(['%PDF-1.4'], 'own.pdf', { type: 'application/pdf' });
    const inspFile = new File(['%PDF-1.4'], 'insp.pdf', { type: 'application/pdf' });
    const specFile = new File(['PK\u0003\u0004'], 'specs.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const photoFile = new File(['png-bytes'], 'drone.png', { type: 'image/png' });

    fireEvent.change(within(dialog).getByTestId('doc-input-REGISTRATION'), { target: { files: [regFile] } });
    fireEvent.change(within(dialog).getByTestId('doc-input-OWNERSHIP'), { target: { files: [ownFile] } });
    fireEvent.change(within(dialog).getByTestId('doc-input-INSPECTION'), { target: { files: [inspFile] } });
    fireEvent.change(within(dialog).getByTestId('doc-input-TECH_SPECS'), { target: { files: [specFile] } });

    const photoInput = dialog.querySelector('input[accept*="image/"][multiple]') as HTMLInputElement;
    if (photoInput) {
      fireEvent.change(photoInput, { target: { files: [photoFile] } });
    } else {
      const fileInputs = Array.from(dialog.querySelectorAll('input[type="file"]')) as HTMLInputElement[];
      const imgInput = fileInputs.find((el) => !el.dataset['testid']);
      if (!imgInput) throw new Error('Missing drone image input');
      fireEvent.change(imgInput, { target: { files: [photoFile] } });
    }

    await waitFor(() => {
      expect((within(dialog).getByLabelText(/Drone Model/i) as HTMLInputElement).value).toBe(
        'DJI Matrice 350 RTK',
      );
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit Application' }));

    await waitFor(() => {
      expect(uploadDroneEvidence).toHaveBeenCalledWith(specFile, 'TECH_SPECS');
      expect(mf1DroneApi.submit).toHaveBeenCalledWith(
        expect.objectContaining({
          documentFiles: expect.objectContaining({
            REGISTRATION: 'uploaded/REGISTRATION/key.pdf',
            OWNERSHIP: 'uploaded/OWNERSHIP/key.pdf',
            INSPECTION: 'uploaded/INSPECTION/key.pdf',
            TECH_SPECS: 'uploaded/TECH_SPECS/key.pdf',
          }),
        }),
      );
    });
  });

  it('shows Technical Specs DOCX download link in application detail modal', async () => {
    URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-doc');
    URL.revokeObjectURL = vi.fn();
    vi.mocked(mf1DroneApi.mine).mockResolvedValueOnce([
      {
        id: 'app-with-specs',
        serialNumber: 'SN-DETAIL-1',
        model: 'DJI Matrice 350 RTK',
        manufacturer: 'DJI',
        registrationNumber: 'VN-UAV-100',
        registrationExpiresAt: '2099-12-31T00:00:00Z',
        documentFiles: {
          OWNERSHIP: 'drone-registration-applications/pilot-1/evidence/OWNERSHIP/own.pdf',
          TECH_SPECS: 'drone-registration-applications/pilot-1/evidence/TECH_SPECS/specs.docx',
          REGISTRATION: 'drone-registration-applications/pilot-1/evidence/REGISTRATION/reg.pdf',
        },
        imageFileKeys: ['drone/img-0'],
        status: 'PENDING',
        reviewNote: null,
        droneId: null,
        createdAt: '2026-12-24T00:00:00Z',
      },
    ]);
    vi.mocked(mf1DroneApi.evidence).mockImplementation(async (_, type) => {
      if (type === 'TECH_SPECS') {
        return new Blob(['docx'], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });
      }
      return new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    });

    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: /Submitted Applications/i }));
    fireEvent.click(await screen.findByText('DJI Matrice 350 RTK'));

    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('Technical Specs')).toBeTruthy();
    expect(dialog.getByText('Word document (.docx)')).toBeTruthy();
    expect(dialog.getByRole('link', { name: 'Download (.docx)' }).getAttribute('download')).toBe(
      'tech_specs.docx',
    );
  });
});
