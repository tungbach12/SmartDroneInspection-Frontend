import { Box } from '@mui/material';
import { useId, type CSSProperties } from 'react';
import {
  resolveCelestialArc,
  resolveCloudTier,
  resolveFogTier,
  resolveRainTier,
  resolveScenePalette,
  resolveWindTier,
  type ResolvedSceneTime,
  type WeatherMood,
} from './weatherSceneUtils';

interface WeatherSceneBackdropProps {
  mood: WeatherMood;
  timeOfDay: ResolvedSceneTime;
  observedAt?: string | null;
  temperatureC?: number | null;
  windSpeedMs: number | null;
  windGustsMs: number | null;
  windDirectionDeg: number | null;
  precipitationMm: number | null;
  cloudCoverPercent: number | null;
  humidityPercent: number | null;
  visibilityKm: number | null;
  wmoWeatherCode?: number | null;
  maxWindMps: number | null;
}

const STAR_POSITIONS: ReadonlyArray<{ x: number; y: number; r: number; delay: string }> = [
  { x: 42, y: 24, r: 1.2, delay: '0s' },
  { x: 96, y: 40, r: 0.9, delay: '0.7s' },
  { x: 148, y: 17, r: 1.5, delay: '1.5s' },
  { x: 205, y: 36, r: 1.1, delay: '0.3s' },
  { x: 274, y: 21, r: 1.4, delay: '2.0s' },
  { x: 336, y: 44, r: 1.0, delay: '1.2s' },
  { x: 410, y: 19, r: 1.5, delay: '2.5s' },
  { x: 472, y: 39, r: 1.1, delay: '0.5s' },
  { x: 545, y: 27, r: 1.4, delay: '1.7s' },
  { x: 610, y: 46, r: 1.0, delay: '2.8s' },
  { x: 668, y: 22, r: 1.6, delay: '1.0s' },
  { x: 724, y: 38, r: 1.1, delay: '2.2s' },
  { x: 768, y: 18, r: 1.3, delay: '0.9s' },
];

const BOKEH_MOTES: ReadonlyArray<{ cx: number; cy: number; r: number; delay: string }> = [
  { cx: 145, cy: 76, r: 3.2, delay: '0s' },
  { cx: 198, cy: 48, r: 2.1, delay: '1.1s' },
  { cx: 315, cy: 62, r: 3.6, delay: '2.2s' },
  { cx: 362, cy: 96, r: 2.4, delay: '0.7s' },
  { cx: 430, cy: 44, r: 2.8, delay: '1.8s' },
  { cx: 510, cy: 82, r: 2.0, delay: '3.0s' },
];

// 30 deterministic rain streaks spanning near & far depths for 5 rain tiers (0 -> 8 -> 14 -> 22 -> 30)
const RAIN_DROPS: ReadonlyArray<{ xPct: number; len: number; width: number; delayFactor: number }> = [
  { xPct: 3, len: 14, width: 1.3, delayFactor: 0.04 },
  { xPct: 8, len: 18, width: 1.6, delayFactor: 0.41 },
  { xPct: 14, len: 13, width: 1.2, delayFactor: 0.77 },
  { xPct: 20, len: 19, width: 1.7, delayFactor: 0.22 },
  { xPct: 26, len: 15, width: 1.3, delayFactor: 0.62 },
  { xPct: 32, len: 20, width: 1.8, delayFactor: 0.91 },
  { xPct: 38, len: 14, width: 1.2, delayFactor: 0.34 },
  { xPct: 44, len: 17, width: 1.6, delayFactor: 0.71 },
  { xPct: 50, len: 15, width: 1.4, delayFactor: 0.14 },
  { xPct: 56, len: 19, width: 1.7, delayFactor: 0.53 },
  { xPct: 62, len: 13, width: 1.2, delayFactor: 0.87 },
  { xPct: 68, len: 18, width: 1.6, delayFactor: 0.29 },
  { xPct: 74, len: 15, width: 1.3, delayFactor: 0.66 },
  { xPct: 80, len: 20, width: 1.8, delayFactor: 0.11 },
  { xPct: 86, len: 14, width: 1.3, delayFactor: 0.48 },
  { xPct: 92, len: 17, width: 1.6, delayFactor: 0.83 },
  { xPct: 96, len: 15, width: 1.4, delayFactor: 0.19 },
  { xPct: 6, len: 22, width: 1.8, delayFactor: 0.57 },
  { xPct: 17, len: 16, width: 1.4, delayFactor: 0.94 },
  { xPct: 29, len: 21, width: 1.7, delayFactor: 0.38 },
  { xPct: 41, len: 17, width: 1.5, delayFactor: 0.81 },
  { xPct: 53, len: 23, width: 1.9, delayFactor: 0.26 },
  { xPct: 65, len: 16, width: 1.4, delayFactor: 0.69 },
  { xPct: 77, len: 22, width: 1.8, delayFactor: 0.08 },
  { xPct: 89, len: 18, width: 1.5, delayFactor: 0.45 },
  { xPct: 11, len: 19, width: 1.6, delayFactor: 0.31 },
  { xPct: 23, len: 24, width: 1.9, delayFactor: 0.74 },
  { xPct: 47, len: 20, width: 1.7, delayFactor: 0.59 },
  { xPct: 71, len: 22, width: 1.8, delayFactor: 0.96 },
  { xPct: 84, len: 19, width: 1.6, delayFactor: 0.16 },
];

const WIND_RIBBONS: ReadonlyArray<{ d: string; width: number; delay: string }> = [
  { d: 'M55 72 Q165 60 280 72 T475 70', width: 1.4, delay: '0s' },
  { d: 'M245 106 Q370 94 495 108 T710 104', width: 1.7, delay: '0.65s' },
  { d: 'M115 144 Q245 134 370 146 T600 140', width: 1.5, delay: '1.3s' },
  { d: 'M385 56 Q505 46 620 58 T780 54', width: 1.9, delay: '0.35s' },
  { d: 'M35 122 Q185 110 315 124 T530 118', width: 2.0, delay: '1.0s' },
  { d: 'M290 156 Q430 145 565 158 T760 154', width: 1.8, delay: '1.65s' },
];

const RAIN_RIPPLES: ReadonlyArray<{ cx: number; cy: number; rx: number; delay: string }> = [
  { cx: 185, cy: 196, rx: 12, delay: '0s' },
  { cx: 360, cy: 204, rx: 14, delay: '0.42s' },
  { cx: 560, cy: 192, rx: 11, delay: '0.84s' },
  { cx: 280, cy: 214, rx: 16, delay: '0.24s' },
  { cx: 470, cy: 208, rx: 13, delay: '0.66s' },
  { cx: 645, cy: 200, rx: 12, delay: '1.08s' },
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function LayeredConifer({
  cx,
  baseY,
  width,
  height,
}: {
  cx: number;
  baseY: number;
  width: number;
  height: number;
}) {
  const hw = width / 2;
  return (
    <path
      d={[
        `M ${cx} ${baseY - height}`,
        `L ${cx + hw * 0.45} ${baseY - height * 0.64}`,
        `L ${cx + hw * 0.22} ${baseY - height * 0.64}`,
        `L ${cx + hw * 0.72} ${baseY - height * 0.34}`,
        `L ${cx + hw * 0.42} ${baseY - height * 0.34}`,
        `L ${cx + hw} ${baseY}`,
        `L ${cx - hw} ${baseY}`,
        `L ${cx - hw * 0.42} ${baseY - height * 0.34}`,
        `L ${cx - hw * 0.72} ${baseY - height * 0.34}`,
        `L ${cx - hw * 0.22} ${baseY - height * 0.64}`,
        `L ${cx - hw * 0.45} ${baseY - height * 0.64}`,
        'Z',
      ].join(' ')}
    />
  );
}

export function WeatherSceneBackdrop({
  mood,
  timeOfDay,
  observedAt = null,
  temperatureC = null,
  windSpeedMs,
  windGustsMs,
  windDirectionDeg,
  precipitationMm,
  cloudCoverPercent,
  humidityPercent,
  visibilityKm,
  wmoWeatherCode = null,
  maxWindMps,
}: WeatherSceneBackdropProps) {
  const uid = useId().replace(/:/g, '');
  const cloudTier = resolveCloudTier(cloudCoverPercent);
  const windTier = resolveWindTier(windSpeedMs, maxWindMps);
  const rainTier = resolveRainTier(precipitationMm, wmoWeatherCode);
  const fogTier = resolveFogTier(humidityPercent, visibilityKm, mood);

  const palette = resolveScenePalette(mood, timeOfDay, cloudTier, temperatureC);
  const orb = resolveCelestialArc(observedAt, timeOfDay);

  const wind = Math.max(0, windSpeedMs ?? 0);
  const gusts = Math.max(wind, windGustsMs ?? wind);
  const maxLimit = maxWindMps && maxWindMps > 0 ? maxWindMps : 12;
  const precip = Math.max(0, precipitationMm ?? 0);

  // Continuous physics layered cleanly on top of the 4-5 discrete intensity tiers
  const cloudDurSec = `${clamp(28 - wind * 1.35, 6.2, 28).toFixed(1)}s`;
  const swayDeg = `${clamp(0.55 + (gusts / maxLimit) * 4.2, 0.55, 5.4).toFixed(2)}deg`;
  const swayDurSec = `${clamp(5.4 - (wind / maxLimit) * 3.3, 1.35, 5.4).toFixed(2)}s`;

  const fogOpacityByTier: Record<number, number> = { 0: 0, 1: 0.24, 2: 0.54, 3: 0.84 };
  const fogFactor = fogOpacityByTier[fogTier] ?? 0;

  // Solar/lunar intensity across Cloud Tiers 1..5 modulated by Fog
  const orbOpacityByTier: Record<number, number> = {
    1: 1.0,
    2: 0.88,
    3: 0.62,
    4: 0.36,
    5: 0.16,
  };
  const orbOpacity = clamp(
    (orbOpacityByTier[cloudTier] ?? 0.7) * (1 - fogFactor * 0.62),
    0.12,
    1,
  );
  const haloRadius = cloudTier === 1 ? 124 : cloudTier === 2 ? 98 : 76;

  // Rain Tiers 0..4 -> Drop count, duration, wind slant & splash ripples
  const dropsByTier: Record<number, number> = { 0: 0, 1: 8, 2: 14, 3: 22, 4: 30 };
  const dropCount = dropsByTier[rainTier] ?? 0;
  const rainDurByTier: Record<number, number> = { 0: 1.2, 1: 1.15, 2: 0.86, 3: 0.62, 4: 0.45 };
  const rainDurNum = rainDurByTier[rainTier] ?? 0.9;
  const rainAngleDeg = `${clamp(5 + (wind / maxLimit) * 16, 5, 23).toFixed(1)}deg`;
  const rainDriftX = `${clamp(-12 - wind * 2.5, -58, -12).toFixed(1)}px`;
  const rippleCountByTier: Record<number, number> = { 0: 0, 1: 1, 2: 3, 3: 5, 4: 6 };
  const rippleCount = rippleCountByTier[rainTier] ?? 0;

  // Wind Tiers 1..4 -> Wind streamlines + elevated gust burst ribbons
  const windLinesByTier: Record<number, number> = { 1: 1, 2: 3, 3: 5, 4: 6 };
  const windLineCount = wind > 1.2 ? (windLinesByTier[windTier] ?? 2) : 0;
  const gustStreaksCount = windTier >= 4 || gusts >= maxLimit * 1.15 ? 2 : windTier >= 3 ? 1 : 0;
  const windRibbonDur = `${clamp(4.5 - (wind / maxLimit) * 2.7, 1.15, 4.5).toFixed(2)}s`;
  const windOpacity = clamp(0.22 + (wind / maxLimit) * 0.6, 0.22, 0.84);
  const windTilt =
    windDirectionDeg != null ? clamp(Math.sin((windDirectionDeg * Math.PI) / 180) * 4.5, -4.5, 4.5) : 0;

  const showBirds =
    !palette.isNight && rainTier === 0 && fogTier < 3 && windTier <= 2 && cloudTier <= 4;
  const showPatrolDrone = mood !== 'storm' && rainTier <= 1 && windTier < 4 && fogTier < 3;

  const skyGradId = `sky-${uid}`;
  const haloGradId = `halo-${uid}`;
  const waterGradId = `water-${uid}`;
  const orbGlowGradId = `orb-reflect-${uid}`;
  const mistGradId = `mist-${uid}`;

  return (
    <Box
      aria-hidden="true"
      data-testid="weather-scene-backdrop"
      data-mood={mood}
      data-time-of-day={timeOfDay}
      data-cloud-tier={cloudTier}
      data-wind-tier={windTier}
      data-rain-tier={rainTier}
      data-fog-tier={fogTier}
      sx={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        zIndex: 0,
      }}
      style={
        {
          '--sdi-cloud-dur': cloudDurSec,
          '--sdi-sway-deg': swayDeg,
          '--sdi-sway-dur': swayDurSec,
          '--sdi-wind-ribbon-dur': windRibbonDur,
          '--sdi-wind-opacity': windOpacity,
          '--sdi-gust-ribbon-dur': windTier >= 4 ? '2.1s' : '3.3s',
        } as CSSProperties
      }
    >
      {/* Layer 0-5: Atmospheric Canvas & Layered Vector Landscape */}
      <svg
        viewBox="0 0 800 240"
        preserveAspectRatio="xMidYMid slice"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
        }}
      >
        <defs>
          <linearGradient id={skyGradId} x1="0%" y1="0%" x2="10%" y2="100%">
            <stop offset="0%" stopColor={palette.skyTop} />
            <stop offset="56%" stopColor={palette.skyMid} />
            <stop offset="100%" stopColor={palette.skyBottom} />
          </linearGradient>
          <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.haloColor} />
            <stop offset="55%" stopColor={palette.haloColor} stopOpacity="0.35" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
          <linearGradient id={waterGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={palette.waterTop} />
            <stop offset="100%" stopColor={palette.waterBottom} />
          </linearGradient>
          <radialGradient id={orbGlowGradId} cx="50%" cy="15%" r="65%">
            <stop offset="0%" stopColor={palette.waterHighlight} />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
          <linearGradient id={mistGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(241, 245, 249, 0)" />
            <stop offset="46%" stopColor="rgba(241, 245, 249, 0.9)" />
            <stop offset="100%" stopColor="rgba(226, 232, 240, 0.16)" />
          </linearGradient>
        </defs>

        {/* Layer 0: Sky backdrop */}
        <rect width="800" height="240" fill={`url(#${skyGradId})`} />

        {/* Layer 1: Night Stars + Shooting Star (dims dynamically across cloud tiers) */}
        {palette.isNight && (
          <g opacity={clamp(1 - (cloudTier - 1) * 0.22, 0.08, 0.94)}>
            {STAR_POSITIONS.map((s) => (
              <circle
                key={`${s.x}-${s.y}`}
                className="sdi-weather-star"
                style={{ animationDelay: s.delay }}
                cx={s.x}
                cy={s.y}
                r={s.r}
                fill="#F8FAFC"
              />
            ))}
            {cloudTier <= 3 && rainTier === 0 && mood !== 'storm' && (
              <line
                className="sdi-weather-shooting-star"
                x1="565"
                y1="28"
                x2="622"
                y2="4"
                stroke="#F8FAFC"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            )}
          </g>
        )}

        {/* Layer 1b: Horizon Celestial Orb + 5-Tier Sun Corona & Solar Bokeh */}
        <g opacity={orbOpacity}>
          <circle
            className="sdi-weather-sun-glow"
            cx={orb.cx}
            cy={orb.cy}
            r={haloRadius}
            fill={`url(#${haloGradId})`}
          />
          {!palette.isNight && cloudTier <= 2 && rainTier === 0 && (
            <>
              <g
                className="sdi-weather-sun-rays"
                opacity={cloudTier === 1 ? 0.34 : 0.18}
                stroke={palette.orbColor}
                strokeWidth={cloudTier === 1 ? 2.4 : 1.8}
                strokeLinecap="round"
              >
                <line x1={orb.cx} y1={orb.cy - 58} x2={orb.cx} y2={orb.cy - 78} />
                <line x1={orb.cx - 51} y1={orb.cy - 40} x2={orb.cx - 65} y2={orb.cy - 54} />
                <line x1={orb.cx + 51} y1={orb.cy - 40} x2={orb.cx + 65} y2={orb.cy - 54} />
                <line x1={orb.cx - 69} y1={orb.cy} x2={orb.cx - 87} y2={orb.cy} />
                <line x1={orb.cx + 69} y1={orb.cy} x2={orb.cx + 87} y2={orb.cy} />
                <line x1={orb.cx - 47} y1={orb.cy + 40} x2={orb.cx - 59} y2={orb.cy + 52} />
                <line x1={orb.cx + 47} y1={orb.cy + 40} x2={orb.cx + 59} y2={orb.cy + 52} />
              </g>
              {cloudTier === 1 && (
                <g fill={palette.orbColor}>
                  {BOKEH_MOTES.map((m) => (
                    <circle
                      key={`${m.cx}-${m.cy}`}
                      className="sdi-weather-bokeh"
                      style={{ animationDelay: m.delay }}
                      cx={m.cx}
                      cy={m.cy}
                      r={m.r}
                    />
                  ))}
                </g>
              )}
            </>
          )}
          <circle cx={orb.cx} cy={orb.cy} r="44" fill={palette.orbColor} />
          {palette.isNight && (
            <circle cx={orb.cx + 16} cy={orb.cy - 10} r="38" fill={palette.skyMid} opacity="0.94" />
          )}
        </g>

        {/* Layer 2: Multi-Depth Shaded Clouds across 5 Tiers */}
        {/* Tier 1+: Delicate far high wisp */}
        <g className="sdi-weather-cloud-a">
          <path
            d="M48 64h116a18 18 0 0 0-3-35.8A25 25 0 0 0 74 34a16 16 0 0 0-26 30Z"
            fill={palette.cloudFill}
            opacity={cloudTier === 1 ? 0.55 : 0.92}
          />
          {cloudTier >= 2 && (
            <path
              d="M522 54h136a20 20 0 0 0-3.5-39.8A29 29 0 0 0 554 19a18 18 0 0 0-32 35Z"
              fill={palette.cloudFill}
              opacity="0.82"
            />
          )}
        </g>

        {/* Tier 3+: Mid-sky fuller banks with shaded underbelly */}
        {cloudTier >= 3 && (
          <g className="sdi-weather-cloud-b">
            <path
              d="M286 80h150a21 21 0 0 0-4-41.6A30 30 0 0 0 322 44a19 19 0 0 0-36 36Z"
              fill={palette.cloudAltFill}
            />
            <path
              d="M292 80h140a16 16 0 0 1-14 8H306a16 16 0 0 1-14-8Z"
              fill={palette.cloudShade}
            />
            <path
              d="M148 46h128a18 18 0 0 0-3-35.5A26 26 0 0 0 182 16a17 17 0 0 0-34 30Z"
              fill={palette.cloudFill}
              opacity="0.78"
            />
          </g>
        )}

        {/* Tier 4-5: Heavy overcast deck + foreground shaded cloud shelves */}
        {cloudTier >= 4 && (
          <g className="sdi-weather-cloud-front">
            <path
              d="M-20 48h230a24 24 0 0 0-5-47.5A38 38 0 0 0 42 8a24 24 0 0 0-62 40Z"
              fill={palette.cloudAltFill}
            />
            <path
              d="M595 72h220a24 24 0 0 0-4-47.5A34 34 0 0 0 645 30a22 22 0 0 0-50 42Z"
              fill={palette.cloudAltFill}
            />
            {cloudTier === 5 && (
              <>
                <path
                  d="M210 38h390a28 28 0 0 0-8-55A44 44 0 0 0 280 2a26 26 0 0 0-70 36Z"
                  fill={palette.cloudShade}
                />
                <rect x="0" y="0" width="800" height="22" fill={palette.cloudShade} opacity="0.55" />
              </>
            )}
          </g>
        )}

        {/* Layer 2b: Soaring Birds (calm / dry / daylight) & Micro Inspection Drone (flyable weather) */}
        {showBirds && (
          <g
            className="sdi-weather-bird"
            fill="none"
            stroke={palette.foreSilhouette}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.56"
          >
            <path d="M624 44c4-4 9-4 12 0 3-4 8-4 12 0" />
            <path d="M658 34c3-3 7-3 9 0 2-3 6-3 9 0" />
            <path d="M645 58c3-3 6-3 8 0 2-3 5-3 8 0" />
          </g>
        )}

        {showPatrolDrone && (
          <g className="sdi-weather-drone-hover" transform="translate(468 88)" opacity="0.86">
            {/* Rotor arms */}
            <line x1="-11" y1="-2" x2="11" y2="-2" stroke="#F8FAFC" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="-8" y1="2" x2="8" y2="2" stroke="#F8FAFC" strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />
            {/* Rotor blades + status beacon */}
            <line x1="-15" y1="-4.5" x2="-7" y2="-4.5" stroke="#BAE6FD" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="7" y1="-4.5" x2="15" y2="-4.5" stroke="#BAE6FD" strokeWidth="1.3" strokeLinecap="round" />
            <rect x="-4.5" y="-2.5" width="9" height="4.5" rx="2" fill={palette.foreSilhouette} stroke="#F8FAFC" strokeWidth="0.9" />
            <circle cx="0" cy="3" r="1.4" fill="#38BDF8" />
          </g>
        )}

        {/* Layer 3a: Distant Mountain Peaks + Sunlit Slope Facets (Santiago-inspired angular depth) */}
        <path
          d="M0 156 L82 114 L172 146 L290 90 L418 144 L542 98 L658 134 L742 104 L800 124 L800 240 L0 240 Z"
          fill={palette.farRidge}
        />
        <g fill={palette.ridgeHighlight}>
          <polygon points="290,90 250,152 290,152" />
          <polygon points="542,98 498,150 542,150" />
          <polygon points="82,114 48,156 82,156" />
        </g>

        {/* Subtle Inspection Skyline: Lattice Pylon & High-rise Silhouettes on Right Bluff */}
        <g fill={palette.farRidge} stroke={palette.farRidge}>
          {/* Lattice transmission tower */}
          <path
            d="M578 138 L585 88 L592 138 M576 102 L594 102 M579 115 L591 115"
            fill="none"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {/* Urban building cluster */}
          <rect x="608" y="102" width="14" height="36" rx="1" stroke="none" />
          <rect x="626" y="110" width="11" height="28" rx="1" stroke="none" />
          <rect x="642" y="96" width="16" height="42" rx="1" stroke="none" />
          <rect x="649" y="88" width="2" height="10" stroke="none" />
          {(timeOfDay === 'sunset' || timeOfDay === 'night') && (
            <g fill="#FDE68A" stroke="none" opacity={timeOfDay === 'night' ? 0.72 : 0.45}>
              <rect x="611" y="107" width="2.2" height="2.2" />
              <rect x="616" y="107" width="2.2" height="2.2" />
              <rect x="611" y="114" width="2.2" height="2.2" />
              <rect x="645" y="102" width="2.4" height="2.4" />
              <rect x="651" y="102" width="2.4" height="2.4" />
              <rect x="645" y="110" width="2.4" height="2.4" />
              <circle cx="650" cy="88" r="1.4" fill="#FCA5A5" />
            </g>
          )}
        </g>

        {/* Layer 3b: Mid-ground Forested Hills + Multi-Tiered Conifers */}
        <path
          d="M0 176 L112 138 L224 166 L358 142 L488 168 L610 132 L724 156 L800 138 L800 240 L0 240 Z"
          fill={palette.midRidge}
        />
        <g fill={palette.midRidge} opacity="0.92">
          <LayeredConifer cx={136} baseY={164} width={22} height={38} />
          <LayeredConifer cx={162} baseY={168} width={18} height={30} />
          <LayeredConifer cx={518} baseY={168} width={20} height={32} />
          <LayeredConifer cx={686} baseY={160} width={24} height={42} />
        </g>

        {/* Layer 3c: Reflective Lake Surface + Glow Column + Timber Dock Silhouette */}
        <rect x="0" y="172" width="800" height="68" fill={`url(#${waterGradId})`} />
        <ellipse cx={orb.cx} cy="184" rx="125" ry="32" fill={`url(#${orbGlowGradId})`} />
        <g
          className="sdi-weather-water-shimmer"
          stroke={palette.waterHighlight}
          strokeWidth="1.6"
          strokeLinecap="round"
        >
          <line x1={orb.cx - 52} y1="184" x2={orb.cx + 52} y2="184" />
          <line x1={orb.cx - 35} y1="194" x2={orb.cx + 35} y2="194" strokeWidth="1.3" opacity="0.85" />
          <line x1={orb.cx - 21} y1="205" x2={orb.cx + 21} y2="205" strokeWidth="1.1" opacity="0.7" />
          <line x1={orb.cx - 12} y1="215" x2={orb.cx + 12} y2="215" strokeWidth="1" opacity="0.55" />
          <line x1="468" y1="192" x2="534" y2="192" strokeWidth="1.1" opacity="0.32" />
        </g>

        {/* Subtle Wooden Inspection Pier reaching into the calm lake (Melbourne aesthetic touch) */}
        <g fill={palette.foreSilhouette} opacity="0.88">
          <polygon points="392,240 416,192 436,192 458,240" />
          <rect x="411" y="182" width="3.5" height="22" rx="1" />
          <rect x="436" y="182" width="3.5" height="22" rx="1" />
          <rect x="394" y="204" width="4" height="28" rx="1" />
          <rect x="452" y="204" width="4" height="28" rx="1" />
          <line x1="412" y1="196" x2="438" y2="196" stroke={palette.waterHighlight} strokeWidth="0.9" opacity="0.5" />
        </g>

        {/* Water splash ripples across Rain Tiers 1-4 */}
        {rippleCount > 0 && (
          <g fill="none" stroke={palette.waterHighlight} strokeWidth="1.2">
            {RAIN_RIPPLES.slice(0, rippleCount).map((rp) => (
              <ellipse
                key={`${rp.cx}-${rp.cy}`}
                className="sdi-weather-rain-ripple"
                style={{ animationDelay: rp.delay }}
                cx={rp.cx}
                cy={rp.cy}
                rx={rp.rx}
                ry="2.3"
              />
            ))}
          </g>
        )}

        {/* Layer 3d: Foreground Swaying Conifers & Botanical Fern Fronds */}
        <path d="M0 190 Q135 208 265 228 L0 240 Z" fill={palette.foreSilhouette} />
        <path d="M800 186 Q665 206 535 228 L800 240 Z" fill={palette.foreSilhouette} />
        <g fill={palette.foreSilhouette}>
          <g className="sdi-weather-sway-tree">
            <LayeredConifer cx={44} baseY={232} width={38} height={84} />
            <LayeredConifer cx={16} baseY={236} width={28} height={64} />
          </g>
          <g className="sdi-weather-sway-tree" style={{ animationDelay: '0.35s' }}>
            <LayeredConifer cx={82} baseY={238} width={30} height={62} />
            <LayeredConifer cx={116} baseY={240} width={22} height={46} />
          </g>
          <g className="sdi-weather-sway-tree" style={{ animationDelay: '0.2s' }}>
            <LayeredConifer cx={756} baseY={236} width={38} height={82} />
            <LayeredConifer cx={786} baseY={238} width={28} height={66} />
          </g>
          <g className="sdi-weather-sway-tree" style={{ animationDelay: '0.6s' }}>
            <LayeredConifer cx={712} baseY={240} width={26} height={54} />
          </g>

          {/* Foreground delicate reeds/botanical leaves swaying with Wind Tier */}
          <g className="sdi-weather-fern-sway">
            <path d="M160 240 Q168 220 180 212 Q172 228 166 240 Z" />
            <path d="M168 240 Q180 226 196 222 Q184 234 174 240 Z" />
          </g>
          <g className="sdi-weather-fern-sway" style={{ animationDelay: '0.5s' }}>
            <path d="M640 240 Q632 220 620 212 Q628 228 634 240 Z" />
            <path d="M632 240 Q620 226 604 222 Q616 234 626 240 Z" />
          </g>
        </g>

        {/* Layer 4: 4-Tier Dynamic Humidity & Visibility Fog Banks */}
        {fogFactor > 0 && (
          <g opacity={fogFactor}>
            <rect
              className="sdi-weather-fog"
              x="-40"
              y={fogTier >= 3 ? '98' : fogTier === 2 ? '122' : '152'}
              width="880"
              height={fogTier >= 3 ? '122' : '90'}
              fill={`url(#${mistGradId})`}
            />
            {fogTier >= 2 && (
              <ellipse
                className="sdi-weather-fog-slow"
                cx="420"
                cy="176"
                rx="430"
                ry={fogTier >= 3 ? 52 : 36}
                fill={`url(#${mistGradId})`}
                opacity="0.76"
              />
            )}
          </g>
        )}

        {/* Layer 5a: 4-Tier Aerodynamic Wind Streamlines & Gust Bursts */}
        {(windLineCount > 0 || gustStreaksCount > 0) && (
          <g
            transform={`rotate(${windTilt} 400 120)`}
            fill="none"
            stroke={palette.accentStreak}
            strokeLinecap="round"
          >
            {WIND_RIBBONS.slice(0, windLineCount).map((line) => (
              <path
                key={line.d}
                className="sdi-weather-wind-ribbon"
                style={{ animationDelay: line.delay }}
                d={line.d}
                strokeWidth={line.width}
              />
            ))}
            {gustStreaksCount >= 1 && (
              <path
                className="sdi-weather-gust-streak"
                d="M160 88 Q320 74 495 90 T735 84"
                strokeWidth="2.3"
              />
            )}
            {gustStreaksCount >= 2 && (
              <path
                className="sdi-weather-gust-streak"
                style={{ animationDelay: '1.15s' }}
                d="M70 132 Q250 118 430 134 T680 128"
                strokeWidth="2.4"
              />
            )}
          </g>
        )}

        {/* Layer 5b: Thunderstorm Dual Forked Lightning */}
        {(mood === 'storm' || rainTier >= 4) && (
          <g className="sdi-weather-lightning-bolt">
            <path d="M492 48 L470 92 L488 94 L462 142 L508 86 L488 84 Z" fill="#FDE68A" />
            <path
              d="M482 94 L506 116 L496 118 L516 136 L498 112 L486 98 Z"
              fill="#FEF3C7"
              opacity="0.85"
            />
          </g>
        )}
      </svg>

      {/* Layer 4b: Atmospheric Haze Veil for low visibility (Tier 2-3 fog) */}
      {fogTier >= 2 && (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            background: `linear-gradient(180deg, rgba(226,232,240,${fogTier >= 3 ? 0.16 : 0.08}) 0%, rgba(241,245,249,${fogTier >= 3 ? 0.28 : 0.14}) 70%, rgba(226,232,240,0.1) 100%)`,
          }}
        />
      )}

      {/* Layer 5c: Thunderstorm Electric Sheet Illumination */}
      {(mood === 'storm' || rainTier >= 4) && (
        <Box
          className="sdi-weather-storm-flash"
          sx={{
            position: 'absolute',
            inset: 0,
            bgcolor: 'rgba(199, 210, 254, 0.26)',
          }}
        />
      )}

      {/* Layer 5d: 5-Tier Rain Falling Streaks */}
      {dropCount > 0 &&
        RAIN_DROPS.slice(0, dropCount).map((drop) => (
          <Box
            key={`${drop.xPct}-${drop.delayFactor}`}
            className="sdi-weather-rain-streak"
            style={
              {
                '--sdi-rain-dur': `${rainDurNum.toFixed(2)}s`,
                '--sdi-rain-angle': rainAngleDeg,
                '--sdi-rain-drift-x': rainDriftX,
                animationDelay: `${(drop.delayFactor * rainDurNum).toFixed(2)}s`,
              } as CSSProperties
            }
            sx={{
              position: 'absolute',
              top: 0,
              left: `${drop.xPct}%`,
              width: precip >= 4 ? drop.width : 1.3,
              height: drop.len,
              borderRadius: '999px',
              bgcolor:
                mood === 'storm' || rainTier >= 4
                  ? 'rgba(224, 242, 254, 0.78)'
                  : 'rgba(241, 245, 249, 0.66)',
            }}
          />
        ))}

      {/* Layer 6a: Adaptive Day/Night Scrim */}
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          background: `linear-gradient(125deg, ${palette.scrimTop} 0%, ${palette.scrimMid} 48%, ${palette.scrimBottom} 100%)`,
        }}
      />
    </Box>
  );
}

/**
 * Crisp white-outline animated hero weather icon matching the visual style of the vector cards.
 */
export function HeroWeatherIcon({
  mood,
  isNight,
  size = 54,
}: {
  mood: WeatherMood;
  isNight: boolean;
  size?: number;
}) {
  if (mood === 'storm') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          className="sdi-weather-cloud-a"
          d="M19 42h27a9.5 9.5 0 0 0 1.4-18.9A13.5 13.5 0 0 0 21 25.5 8.5 8.5 0 0 0 19 42Z"
          stroke="rgba(255,255,255,0.95)"
          strokeWidth="2.4"
          strokeLinejoin="round"
          fill="rgba(255,255,255,0.08)"
        />
        <path
          className="sdi-weather-lightning-bolt"
          d="M34 40 L28 50 L33 50 L30 58 L39 47 L34 47 Z"
          fill="#FDE047"
        />
        <line
          className="sdi-metric-drop-anim"
          x1="21"
          y1="45"
          x2="18.5"
          y2="52"
          stroke="rgba(255,255,255,0.88)"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <line
          className="sdi-metric-drop-anim"
          style={{ animationDelay: '0.45s' }}
          x1="44"
          y1="45"
          x2="41.5"
          y2="52"
          stroke="rgba(255,255,255,0.88)"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (mood === 'rain') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          className="sdi-weather-cloud-a"
          d="M19 40h27a9.5 9.5 0 0 0 1.4-18.9A13.5 13.5 0 0 0 21 23.5 8.5 8.5 0 0 0 19 40Z"
          stroke="rgba(255,255,255,0.95)"
          strokeWidth="2.4"
          strokeLinejoin="round"
          fill="rgba(255,255,255,0.08)"
        />
        <line
          className="sdi-metric-drop-anim"
          x1="23"
          y1="44"
          x2="20"
          y2="52"
          stroke="#BAE6FD"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <line
          className="sdi-metric-drop-anim"
          style={{ animationDelay: '0.32s' }}
          x1="32"
          y1="44"
          x2="29"
          y2="52"
          stroke="#BAE6FD"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <line
          className="sdi-metric-drop-anim"
          style={{ animationDelay: '0.64s' }}
          x1="41"
          y1="44"
          x2="38"
          y2="52"
          stroke="#BAE6FD"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (mood === 'fog') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          d="M18 35h28a8.5 8.5 0 0 0 1.2-16.9A12 12 0 0 0 21.5 21 7.5 7.5 0 0 0 18 35Z"
          stroke="rgba(255,255,255,0.92)"
          strokeWidth="2.3"
          strokeLinejoin="round"
          fill="rgba(255,255,255,0.08)"
        />
        <g className="sdi-weather-fog" stroke="rgba(255,255,255,0.88)" strokeWidth="2.3" strokeLinecap="round">
          <line x1="15" y1="43" x2="48" y2="43" />
          <line x1="20" y1="50" x2="44" y2="50" />
        </g>
      </svg>
    );
  }

  if (mood === 'sunny' && !isNight) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r="11.5"
          stroke="rgba(255,255,255,0.96)"
          strokeWidth="2.5"
          fill="rgba(255,255,255,0.18)"
        />
        <g className="sdi-weather-sun-rays" stroke="rgba(255,255,255,0.95)" strokeWidth="2.3" strokeLinecap="round">
          <line x1="32" y1="9" x2="32" y2="15" />
          <line x1="32" y1="49" x2="32" y2="55" />
          <line x1="9" y1="32" x2="15" y2="32" />
          <line x1="49" y1="32" x2="55" y2="32" />
          <line x1="15.8" y1="15.8" x2="20" y2="20" />
          <line x1="44" y1="44" x2="48.2" y2="48.2" />
          <line x1="48.2" y1="15.8" x2="44" y2="20" />
          <line x1="20" y1="44" x2="15.8" y2="48.2" />
        </g>
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      {isNight ? (
        <path
          d="M44 17a10.5 10.5 0 0 0 11 11 10.5 10.5 0 1 1-11-11Z"
          stroke="rgba(255,255,255,0.92)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      ) : (
        <g>
          <circle cx="41" cy="23" r="7.5" stroke="rgba(255,255,255,0.92)" strokeWidth="2.2" />
          <g className="sdi-weather-sun-rays" stroke="rgba(255,255,255,0.9)" strokeWidth="1.9" strokeLinecap="round">
            <line x1="41" y1="10.5" x2="41" y2="13.5" />
            <line x1="53.5" y1="23" x2="50.5" y2="23" />
            <line x1="49.8" y1="14.2" x2="47.6" y2="16.4" />
            <line x1="32.2" y1="14.2" x2="34.4" y2="16.4" />
            <line x1="49.8" y1="31.8" x2="47.6" y2="29.6" />
          </g>
        </g>
      )}
      <path
        className="sdi-weather-cloud-a"
        d="M17 48h28.5a9.5 9.5 0 0 0 1.4-18.9A13.5 13.5 0 0 0 20.5 31 8.5 8.5 0 0 0 17 48Z"
        stroke="rgba(255,255,255,0.96)"
        strokeWidth="2.5"
        strokeLinejoin="round"
        fill="rgba(255,255,255,0.12)"
      />
    </svg>
  );
}
