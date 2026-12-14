import { describe, expect, it } from 'vitest';
import { isDroneSpecCoreComplete, parseDroneSpecDocumentText } from './droneSpecOcr';

const SAMPLE_PRESETS = [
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
    features: ['RTK_POSITIONING', 'THERMAL_CAMERA', 'OBSTACLE_AVOIDANCE'],
  },
];

describe('droneSpecOcr', () => {
  it('parses all specs and capabilities cleanly from Technical Specs PDF text', () => {
    const raw = `
      UAV Registration Certificate
      Drone Model: DJI Matrice 350 RTK
      Manufacturer: DJI
      Serial Number: DJI-M350-SG-0021
      Registration Number: VN-DRN-2026-0021
      Expiry Date: 2028-12-31
      MTOW: 9.20 kg
      Max Flight Time: 55 minutes
      Max Wind Resistance: 12 m/s
      Max Service Ceiling: 7000 m
      Optical Zoom: 23x
      Camera Sensor: Zenmuse H20T / H30T (48 MP)
      RTK GNSS Positioning · Thermal Camera · LiDAR Scanner · Weatherproof (IP55)
    `;

    const parsed = parseDroneSpecDocumentText(raw, '04-technical-specs-DJI-M350-RTK.pdf', SAMPLE_PRESETS);

    expect(isDroneSpecCoreComplete(parsed)).toBe(true);
    expect(parsed.model).toBe('DJI Matrice 350 RTK');
    expect(parsed.manufacturer).toBe('DJI');
    expect(parsed.serialNumber).toBe('DJI-M350-SG-0021');
    expect(parsed.registrationNumber).toBe('VN-DRN-2026-0021');
    expect(parsed.registrationExpiresAt).toBe('2028-12-31');
    expect(parsed.mtowKg).toBe(9.2);
    expect(parsed.maxFlightTimeMinutes).toBe(55);
    expect(parsed.maxWindResistanceMps).toBe(12);
    expect(parsed.maxAltitudeMeters).toBe(7000);
    expect(parsed.opticalZoomLevel).toBe('23');
    expect(parsed.cameraSensor).toBe('Zenmuse H20T / H30T (48 MP)');
    expect(parsed.features).toEqual(
      expect.arrayContaining(['RTK_POSITIONING', 'THERMAL_CAMERA', 'LIDAR_SCANNER', 'WEATHERPROOF_IP']),
    );
    expect(parsed.validationWarnings).toEqual([]);
  });

  it('flags expired registration and leaves incomplete scans non-complete for backend fallback', () => {
    const partial = parseDroneSpecDocumentText('Drone Model: DJI Matrice 350 RTK\nExpiry Date: 31/12/2020');

    expect(isDroneSpecCoreComplete(partial)).toBe(false);
    expect(partial.registrationExpiresAt).toBe('2020-12-31');
    expect(partial.documentExpired).toBe(true);
    expect(partial.validationWarnings).toContain('DOCUMENT_EXPIRED');
  });
});
