import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { postWithBrowserCsrf } from '@/shared/api/client';
import { CambayTileCanvasOverlay } from './CambayTileCanvasOverlay';
import {
  clearCambayTileCacheForTests,
  decodeCambayVectorTile,
  evaluateAirspaceRemote,
  getCachedCambayFeaturesNearPoint,
  seedCambayTileForTests,
} from './cambayTilesClient';
import {
  clearRemoteAirspaceEvaluationCacheForTests,
  useRemoteAirspaceEvaluation,
} from './useRemoteAirspaceEvaluation';
import { evaluateTelemetryAirspaceProximity } from './airspaceZones';
import { latToWorldY, lonToWorldX, worldXToLon, worldYToLat } from './webMercator';

vi.mock('@/shared/api/client', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/client')>('@/shared/api/client');
  return {
    ...actual,
    postWithBrowserCsrf: vi.fn(),
  };
});

// Uncompressed MVT bytes extracted verbatim from public/airspace/vietnam-cambay.pmtiles tile 11/1638/930
const SAMPLE_MVT_11_1638_930_BASE64 =
  'GpMNCghmZWF0dXJlcxKQAhIEAAABARgDIoUCCbgpkgfiBwD6A+YDAADyB8sHAAD5BAQBAgAEAwABBAMAEwIDBgkMCwoHFg8MBwYHFhUAAQQBAgMIBwYHHhMIAwYDCAcEBQIDAgEAAwIBAQMBCwEHABUIHwQFCgsKCQgLDBcIBwoNDAcGBQABAwUBBQMFAwMBBQMHBxcDBwABAwMABQIABAkCBwIDAAMCAQABAQEAFQIBAAECAAIBFAcGAQQDAgAAAQQHAAECAwYFAgACAwQAAgEGAQQBCAUUExYTBgUGBwQFABUCAQIAAgEGCwAHAQUABQEDAAMDCwMJAwsBBwANAgUAIwEFABEBAwAFAQsBAwADAwMAAwEFAQMAAwEDAAcPEoMDEgQAAgEBGAMi+AIJ/jf4FroLBgYIDgwMCA4KCgQGAAIECggSCg4GCgoGBgYCBAACBA4EDAoMDg4ECAgSAAIMGA4UGCgaJgQIEhQIDAgODioSMA4UGhwMCg4ODBAOEAoQAgoACgMGDwYNAgAEJAYmCAIAAQUAGQQVAQkDCwkRBRMAGwINBgcQDQYAAgECAAgCBAIECAEEAgQMDAIEAAIKCgIEBgQIAggEDAwGBAQCAgQCAgAGAgQABAYICgYICgoGBAQABgICAgYIBgIEAgYEAgoAGAYEAAYBBgACAgYCAgYABgIAAgQEAAICAgAGAgQEAgYKCAgCDAAEAggGBAgMDAIGAAgCAhYACAIKBgwEBgQIBgQEBAYCAgACAgIAAgYEBAQOBAwBBgMCAAQHAAECAAQDBAAEAgACBAYIEAEEAQYDBAACAQICCAoSBgoGBgIEBgoMChAQBAIEBAQCBAEEAAQFCgAAARAABAIEBAIEBgIGAAgCDAYMCAQEAF6vCwAA8wcPEoQDEgQAAwEBGAMi+QIJsjz4FroLAPoD5gMAAJwDAwMLBwsFBwEFAAUBAQMDAwMBDwAAAgkAAwYDAAMCAwEDAwMBDw8LCQUJAQMFBQUJCREBBwIBAAEEAwIFAgMHDwMFAAEDAQMAAwQBAAACAwgBAAUECwINAwMDBQMAAQEBAAEBAQMFAwMHBQUDCwMJBQcBFQABAQAHAQULCwMHBwUDAQsABwEJBwEFAwMFAQEAAQEDAAEDAQAABQEFBQEBAQUABQIDABcFCQADAQEFAQMHBQEFAQEABQMDCQUHCQkFBQcAAwEDAAUBAQEDAwEFAwsLBwMHAQUDAQMJCQABAQMLCwEDAgMDBwMBBwEBAAECBQAPDgUIAQ4AHAYUChIEDAIKAxYAGgIGAQAlByMFAAMOARAFBAUACQEJCQ8NDwsPDQ0LCRkbDRMRLw0pBw0HCxETAwcZJRcnDRMLFwABBxEDBw0NCQsDCwMNAAEBAwUFCQUFCQkNBxEDCQABAwUJCQcNCwsHDQUFDxKEAhIEAAQBARgDIvkBCbgokgfCBwAIAgQABAIEAgYABAQEAAQCBAIMAAYCBAASAgYAJAEGAA4CCAQMBAoEDAAEAgQABgIGAAgFDAECAQABAgAWAwYFCAUGFRQTFAcGAwIFAgECAwABBAEABQYBBAACAwgAAgEAAwQFAhMIAQIBAAACAQIAFgICAAIBAgAEAQQBCAMKAQAABgQEAAIECAgYBAgCBgQEBAYCBgQGAAIFBgsICQ4HCAsYBwwJCgkMAwYHIAAWAggCDAIEAQIABAECAQQDBgcIBQQHBB0UBQgHCAEEAwIAAhUWBQgLCBUQCQgLDAUKAQQAFAMEAAIDBAEAAwIA8QYPEpEBEgQABQEGGAMihgEJgETiGeIDAKwSAwAJARcAHwgnEAcEDQAbAwsDBQADAgEACQYBAAsICQQRAA8FCwkRExcdCxEFBwcFCwULAwMDBQMNCw8PBwUFAwEAGwcDAQkCAwEFAQMFBwMPCRcPCwUHAQMBCQILBAkGBQQPCAkCBwAHARMHkQGJCKoCAADzB7UDAAMXDxKMARIEAAcBBhgDIoEBCeQ/4CrSAwQCCAIMBhgQEAoIBAQGBgIEAgoBBAIcCAIABgQIBhAQDgwGBAQEDAQMBggGBggMEhgeEhQMChAGEgAKAwwHAgAKBQIABAEGAAwEHAQOAAgDKA8gBxgACgIEAAC2CgEAALwNvwEAvQOPGRQICAIIAAoBEAcGAwoFDAMPGgJpZBoIbGF5ZXJfaWQiBCj6wAIiAigBIgQo/MACIgQo/cACIgQopcECIgQoo4wDIgIoAiIEKLGMAyiAIHgC';

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

afterEach(() => {
  cleanup();
  clearCambayTileCacheForTests();
  clearRemoteAirspaceEvaluationCacheForTests();
  vi.clearAllMocks();
});

describe('cambayTilesClient & CambayTileCanvasOverlay', () => {
  it('round-trips Web Mercator projection helpers accurately', () => {
    const lat = 10.7789;
    const lon = 106.7082;
    const zoom = 14;
    const wx = lonToWorldX(lon, zoom);
    const wy = latToWorldY(lat, zoom);
    expect(worldXToLon(wx, zoom)).toBeCloseTo(lon, 6);
    expect(worldYToLat(wy, zoom)).toBeCloseTo(lat, 6);
  });

  it('decodes real BQP MVT vector tile payload with layer_id and polygon rings', () => {
    expect(decodeCambayVectorTile(new Uint8Array(0))).toBeNull();

    const decoded = decodeCambayVectorTile(base64ToUint8Array(SAMPLE_MVT_11_1638_930_BASE64));
    expect(decoded).not.toBeNull();
    expect(decoded!.extent).toBe(4096);
    expect(decoded!.features).toHaveLength(6);
    expect(decoded!.features[0]?.id).toBe(41082);
    expect(decoded!.features[0]?.layerId).toBe(1);
    expect(decoded!.features[0]?.rings[0]?.length).toBeGreaterThanOrEqual(3);
  });

  it('renders canvas overlay gracefully without crashing in jsdom', () => {
    render(
      <CambayTileCanvasOverlay
        width={700}
        height={420}
        zoom={14}
        topLeftWorldX={lonToWorldX(106.7082, 14) - 350}
        topLeftWorldY={latToWorldY(10.7789, 14) - 210}
      />,
    );
    const canvas = screen.getByTestId('cambay-vector-canvas') as HTMLCanvasElement;
    expect(canvas.tagName).toBe('CANVAS');
    expect(canvas.getAttribute('aria-hidden')).toBe('true');
  });

  it('posts point and boundaryPolygon payloads to /airspace/evaluate', async () => {
    const mockedPost = vi.mocked(postWithBrowserCsrf);
    mockedPost.mockResolvedValue({
      data: {
        latitude: 10.7789,
        longitude: 106.7082,
        classification: 'RESTRICTED_ZONE',
        messageCode: 'MSG28',
        advisoryMessage: 'MSG28',
        portalUrl: 'https://cambay.mod.gov.vn',
        matchingZones: [],
        nearbyZones: [],
      },
    } as never);

    const res = await evaluateAirspaceRemote(10.7789, 106.7082, [
      { latitude: 10.778, longitude: 106.708 },
      { latitude: 10.779, longitude: 106.708 },
      { latitude: 10.779, longitude: 106.709 },
    ]);

    expect(res.classification).toBe('RESTRICTED_ZONE');
    expect(mockedPost).toHaveBeenCalledWith('/airspace/evaluate', {
      latitude: 10.7789,
      longitude: 106.7082,
      boundaryPolygon: [
        { latitude: 10.778, longitude: 106.708 },
        { latitude: 10.779, longitude: 106.708 },
        { latitude: 10.779, longitude: 106.709 },
      ],
    });
  });

  it('evaluates proximity against decoded BQP PMTiles polygons with configurable buffer', () => {
    const decoded = decodeCambayVectorTile(base64ToUint8Array(SAMPLE_MVT_11_1638_930_BASE64));
    expect(decoded).not.toBeNull();
    // Seed real tile 11/1638/930 (~16.05N, 108.05E Da Nang BQP zone #41082 layer_id=1)
    seedCambayTileForTests(11, 1638, 930, decoded);

    // Center of tile 11/1638/930 -> calculate one vertex of polygon #41082 inside the zone
    const features = getCachedCambayFeaturesNearPoint(16.1, 108.05, 5000);
    expect(features.length).toBeGreaterThan(0);
    const noFly = features.find((f) => f.layerId === 1 && f.rings[0] && f.rings[0].length >= 3)!;
    expect(noFly).toBeDefined();
    const ring = noFly.rings[0]!;
    const avgLat = ring.reduce((acc, pt) => acc + pt.lat, 0) / ring.length;
    const avgLon = ring.reduce((acc, pt) => acc + pt.lon, 0) / ring.length;

    const evalInside = evaluateTelemetryAirspaceProximity(avgLat, avgLon, 120);
    expect(evalInside.insideNoFlyZone || evalInside.withinBuffer).toBe(true);
    expect(evalInside.zone?.code).toMatch(/^BQP-CB-/);
  });

  it('deduplicates concurrent useRemoteAirspaceEvaluation lookups and caches resolved results', async () => {
    const mockedPost = vi.mocked(postWithBrowserCsrf);
    mockedPost.mockResolvedValue({
      data: {
        latitude: 10.7789,
        longitude: 106.7082,
        classification: 'NO_FLY_ZONE',
        messageCode: 'MSG27',
        advisoryMessage: 'MSG27',
        portalUrl: 'https://cambay.mod.gov.vn',
        matchingZones: [],
        nearbyZones: [],
      },
    } as never);

    function Probe({ label }: { label: string }) {
      const res = useRemoteAirspaceEvaluation(10.7789, 106.7082, undefined, true);
      return <span data-testid={label}>{res?.classification ?? 'pending'}</span>;
    }

    const firstRender = render(
      <>
        <Probe label="p1" />
        <Probe label="p2" />
      </>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('p1').textContent).toBe('NO_FLY_ZONE');
      expect(screen.getByTestId('p2').textContent).toBe('NO_FLY_ZONE');
    });
    expect(mockedPost).toHaveBeenCalledTimes(1);

    firstRender.unmount();
    render(<Probe label="p3" />);
    expect(screen.getByTestId('p3').textContent).toBe('NO_FLY_ZONE');
    expect(mockedPost).toHaveBeenCalledTimes(1);
  });
});
