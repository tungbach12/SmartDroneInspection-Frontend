import { Box } from '@mui/material';
import { useId, type CSSProperties } from 'react';
import {
  resolveScenePalette,
  type ResolvedSceneTime,
  type WeatherMood,
} from './weatherSceneUtils';

interface WeatherSceneBackdropProps {
  mood: WeatherMood;
  timeOfDay: ResolvedSceneTime;
  windSpeedMs: number | null;
  windGustsMs: number | null;
  windDirectionDeg: number | null;
  precipitationMm: number | null;
  cloudCoverPercent: number | null;
  humidityPercent: number | null;
  visibilityKm: number | null;
  maxWindMps: number | null;
}

const STAR_POSITIONS: ReadonlyArray<{ x: number; y: number; r: number; delay: string }> = [
  { x: 58, y: 24, r: 1.3, delay: '0s' },
  { x: 118, y: 42, r: 1.0, delay: '0.8s' },
  { x: 175, y: 18, r: 1.4, delay: '1.6s' },
  { x: 245, y: 34, r: 1.1, delay: '0.4s' },
  { x: 312, y: 20, r: 1.5, delay: '2.1s' },
  { x: 392, y: 38, r: 1.0, delay: '1.1s' },
  { x: 468, y: 22, r: 1.4, delay: '2.6s' },
  { x: 545, y: 46, r: 1.1, delay: '0.6s' },
  { x: 618, y: 26, r: 1.6, delay: '1.8s' },
  { x: 690, y: 40, r: 1.1, delay: '2.9s' },
  { x: 745, y: 24, r: 1.3, delay: '1.3s' },
];

const RAIN_DROPS: ReadonlyArray<{ xPct: number; len: number; delayFactor: number }> = [
  { xPct: 5, len: 14, delayFactor: 0.05 },
  { xPct: 11, len: 18, delayFactor: 0.42 },
  { xPct: 17, len: 12, delayFactor: 0.78 },
  { xPct: 24, len: 16, delayFactor: 0.23 },
  { xPct: 30, len: 14, delayFactor: 0.61 },
  { xPct: 36, len: 19, delayFactor: 0.91 },
  { xPct: 43, len: 13, delayFactor: 0.34 },
  { xPct: 49, len: 17, delayFactor: 0.72 },
  { xPct: 55, len: 15, delayFactor: 0.14 },
  { xPct: 62, len: 18, delayFactor: 0.53 },
  { xPct: 68, len: 13, delayFactor: 0.87 },
  { xPct: 74, len: 17, delayFactor: 0.29 },
  { xPct: 81, len: 15, delayFactor: 0.66 },
  { xPct: 87, len: 18, delayFactor: 0.11 },
  { xPct: 93, len: 14, delayFactor: 0.48 },
  { xPct: 97, len: 16, delayFactor: 0.83 },
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function WeatherSceneBackdrop({
  mood,
  timeOfDay,
  windSpeedMs,
  windGustsMs,
  windDirectionDeg,
  precipitationMm,
  cloudCoverPercent,
  humidityPercent,
  visibilityKm,
  maxWindMps,
}: WeatherSceneBackdropProps) {
  const uid = useId().replace(/:/g, '');
  const palette = resolveScenePalette(mood, timeOfDay);

  const wind = Math.max(0, windSpeedMs ?? 0);
  const gusts = Math.max(wind, windGustsMs ?? wind);
  const maxLimit = maxWindMps && maxWindMps > 0 ? maxWindMps : 12;
  const precip = Math.max(0, precipitationMm ?? 0);
  const clouds = clamp(cloudCoverPercent ?? (mood === 'sunny' ? 12 : mood === 'cloudy' ? 45 : 88), 0, 100);
  const humidity = clamp(humidityPercent ?? 65, 0, 100);
  const visKm = visibilityKm ?? 15;

  // Derived atmospheric physics for visual layers
  const cloudDurSec = `${clamp(28 - wind * 1.3, 6.5, 28).toFixed(1)}s`;
  const swayDeg = `${clamp(0.7 + (gusts / maxLimit) * 3.8, 0.7, 5.2).toFixed(2)}deg`;
  const swayDurSec = `${clamp(5.2 - (wind / maxLimit) * 3.0, 1.5, 5.2).toFixed(2)}s`;

  const mistFromHumidity = humidity >= 70 ? ((humidity - 70) / 30) * 0.42 : 0;
  const mistFromVis = visKm < 5 ? ((5 - Math.max(0.2, visKm)) / 4.8) * 0.68 : 0;
  const fogFactor = mood === 'fog' ? Math.max(0.58, mistFromVis, mistFromHumidity) : Math.max(mistFromHumidity, mistFromVis);

  const orbOpacity = clamp(1 - (clouds / 100) * 0.45 - fogFactor * 0.72, 0.16, 1);

  const showRain = precip > 0.05 || mood === 'rain' || mood === 'storm';
  const dropCount = !showRain
    ? 0
    : precip >= 4 || mood === 'storm'
      ? 16
      : precip >= 1
        ? 11
        : 7;
  const rainDurNum = clamp(1.15 - Math.min(12, precip) * 0.055, 0.48, 1.15);
  const rainAngleDeg = `${clamp(6 + (wind / maxLimit) * 14, 6, 22).toFixed(1)}deg`;
  const rainDriftX = `${clamp(-14 - wind * 2.2, -52, -14).toFixed(1)}px`;

  const windLineCount = wind >= maxLimit ? 5 : wind >= 5 ? 4 : wind >= 2 ? 2 : 0;
  const windRibbonDur = `${clamp(4.4 - (wind / maxLimit) * 2.4, 1.3, 4.4).toFixed(2)}s`;
  const windOpacity = clamp(0.24 + (wind / maxLimit) * 0.56, 0.24, 0.8);
  const windTilt =
    windDirectionDeg != null ? clamp(Math.sin((windDirectionDeg * Math.PI) / 180) * 4, -4, 4) : 0;

  const showBirds =
    !palette.isNight &&
    mood !== 'rain' &&
    mood !== 'storm' &&
    mood !== 'fog' &&
    wind < maxLimit * 0.85;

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
        } as CSSProperties
      }
    >
      {/* Layer 0-3: Sky, Celestial Body, Clouds & Layered Landscape Vector SVG */}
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
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
          <linearGradient id={waterGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={palette.waterTop} />
            <stop offset="100%" stopColor={palette.waterBottom} />
          </linearGradient>
          <radialGradient id={orbGlowGradId} cx="50%" cy="15%" r="60%">
            <stop offset="0%" stopColor={palette.waterHighlight} />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
          <linearGradient id={mistGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(241, 245, 249, 0)" />
            <stop offset="48%" stopColor="rgba(241, 245, 249, 0.88)" />
            <stop offset="100%" stopColor="rgba(226, 232, 240, 0.15)" />
          </linearGradient>
        </defs>

        {/* Layer 0: Sky canvas */}
        <rect width="800" height="240" fill={`url(#${skyGradId})`} />

        {/* Layer 1: Night Stars + Shooting Star (when night/storm) */}
        {palette.isNight && (
          <g opacity={clamp(1 - clouds / 115, 0.12, 0.9)}>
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
            {clouds < 65 && mood !== 'storm' && mood !== 'rain' && (
              <line
                className="sdi-weather-shooting-star"
                x1="560"
                y1="26"
                x2="612"
                y2="2"
                stroke="#F8FAFC"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            )}
          </g>
        )}

        {/* Layer 1b: Horizon Celestial Orb (Sun / Moon) */}
        <g opacity={orbOpacity}>
          <circle
            className="sdi-weather-sun-glow"
            cx="265"
            cy="128"
            r="96"
            fill={`url(#${haloGradId})`}
          />
          {mood === 'sunny' && !palette.isNight && (
            <g className="sdi-weather-sun-rays" opacity="0.22" stroke={palette.orbColor} strokeWidth="2">
              <line x1="265" y1="62" x2="265" y2="48" />
              <line x1="210" y1="84" x2="200" y2="74" />
              <line x1="320" y1="84" x2="330" y2="74" />
              <line x1="196" y1="126" x2="182" y2="126" />
              <line x1="334" y1="126" x2="348" y2="126" />
            </g>
          )}
          <circle cx="265" cy="128" r="46" fill={palette.orbColor} />
          {palette.isNight && (
            <circle cx="283" cy="118" r="40" fill={palette.skyMid} opacity="0.92" />
          )}
        </g>

        {/* Layer 2: Multi-depth Parallax Clouds & Soaring Birds */}
        {clouds >= 8 && (
          <g className="sdi-weather-cloud-a" fill={palette.cloudFill}>
            <path d="M55 68h118a20 20 0 0 0-3-39.7A27 27 0 0 0 80 35a18 18 0 0 0-25 33Z" />
            {clouds >= 35 && (
              <path
                opacity="0.72"
                d="M525 56h132a22 22 0 0 0-3.5-43.7A30 30 0 0 0 558 19a19 19 0 0 0-33 37Z"
              />
            )}
          </g>
        )}
        {clouds >= 28 && (
          <g className="sdi-weather-cloud-b" fill={palette.cloudAltFill}>
            <path d="M295 82h144a21 21 0 0 0-4-41.6A29 29 0 0 0 330 46a19 19 0 0 0-35 36Z" />
            {clouds >= 70 && (
              <path
                opacity="0.88"
                d="M140 50h175a24 24 0 0 0-5-47.5A34 34 0 0 0 182 14a21 21 0 0 0-42 36Z"
              />
            )}
            {clouds >= 70 && (
              <path
                opacity="0.85"
                d="M615 74h160a22 22 0 0 0-4-43.5A30 30 0 0 0 652 38a20 20 0 0 0-37 36Z"
              />
            )}
          </g>
        )}

        {showBirds && (
          <g
            className="sdi-weather-bird"
            fill="none"
            stroke={palette.foreSilhouette}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.58"
          >
            <path d="M624 44c4-4 9-4 12 0 3-4 8-4 12 0" />
            <path d="M658 34c3-3 7-3 9 0 2-3 6-3 9 0" />
            <path d="M645 58c3-3 6-3 8 0 2-3 5-3 8 0" />
          </g>
        )}

        {/* Layer 3a: Distant Mountain Ridge + Subtle Infrastructure Silhouettes */}
        <path
          d="M0 156 L82 114 L172 146 L290 92 L416 144 L542 98 L658 134 L742 104 L800 124 L800 240 L0 240 Z"
          fill={palette.farRidge}
        />
        {/* Subtle distant building/tower skyline tucked along right ridge */}
        <g fill={palette.farRidge} opacity="0.9">
          <rect x="608" y="102" width="14" height="36" rx="1" />
          <rect x="626" y="110" width="11" height="28" rx="1" />
          <rect x="642" y="96" width="16" height="42" rx="1" />
          <rect x="649" y="88" width="2" height="10" />
        </g>

        {/* Layer 3b: Mid-ground Forested Ridge */}
        <path
          d="M0 176 L112 138 L224 166 L358 142 L488 168 L610 132 L724 156 L800 138 L800 240 L0 240 Z"
          fill={palette.midRidge}
        />

        {/* Layer 3c: Reflective Lake Horizon Band */}
        <rect x="0" y="172" width="800" height="68" fill={`url(#${waterGradId})`} />
        <ellipse cx="265" cy="184" rx="115" ry="30" fill={`url(#${orbGlowGradId})`} />
        <g className="sdi-weather-water-shimmer" stroke={palette.waterHighlight} strokeWidth="1.6" strokeLinecap="round">
          <line x1="218" y1="184" x2="312" y2="184" />
          <line x1="234" y1="195" x2="298" y2="195" strokeWidth="1.3" opacity="0.8" />
          <line x1="246" y1="207" x2="286" y2="207" strokeWidth="1.1" opacity="0.65" />
          <line x1="468" y1="192" x2="534" y2="192" strokeWidth="1.1" opacity="0.35" />
        </g>

        {/* Water splash ripples when raining */}
        {showRain && (
          <g fill="none" stroke={palette.waterHighlight} strokeWidth="1.2">
            <ellipse className="sdi-weather-rain-ripple" cx="185" cy="196" rx="12" ry="2.2" />
            <ellipse
              className="sdi-weather-rain-ripple"
              style={{ animationDelay: '0.45s' }}
              cx="360"
              cy="204"
              rx="14"
              ry="2.5"
            />
            <ellipse
              className="sdi-weather-rain-ripple"
              style={{ animationDelay: '0.9s' }}
              cx="560"
              cy="192"
              rx="11"
              ry="2"
            />
          </g>
        )}

        {/* Layer 3d: Foreground Pine Silhouettes & Swaying Trees (speed reacts to Wind) */}
        <path
          d="M0 192 Q130 208 260 226 L0 240 Z"
          fill={palette.foreSilhouette}
        />
        <path
          d="M800 186 Q670 206 540 228 L800 240 Z"
          fill={palette.foreSilhouette}
        />
        <g fill={palette.foreSilhouette}>
          <g className="sdi-weather-sway-tree">
            <polygon points="34,230 50,154 66,230" />
            <polygon points="10,235 24,174 38,235" />
          </g>
          <g className="sdi-weather-sway-tree" style={{ animationDelay: '0.4s' }}>
            <polygon points="62,235 76,176 90,235" />
            <polygon points="102,238 113,190 124,238" />
          </g>
          <g className="sdi-weather-sway-tree" style={{ animationDelay: '0.25s' }}>
            <polygon points="736,234 752,158 768,234" />
            <polygon points="768,236 782,172 796,236" />
          </g>
          <g className="sdi-weather-sway-tree" style={{ animationDelay: '0.7s' }}>
            <polygon points="702,238 714,184 726,238" />
          </g>
        </g>

        {/* Layer 4: Dynamic Humidity / Low-Visibility Horizon Mist Bands */}
        {fogFactor > 0.04 && (
          <g opacity={clamp(fogFactor, 0.05, 0.88)}>
            <rect
              className="sdi-weather-fog"
              x="-40"
              y="118"
              width="880"
              height="96"
              fill={`url(#${mistGradId})`}
            />
            <ellipse
              className="sdi-weather-fog-slow"
              cx="420"
              cy="178"
              rx="420"
              ry="42"
              fill={`url(#${mistGradId})`}
              opacity="0.72"
            />
          </g>
        )}

        {/* Layer 5a: Aerodynamic Wind Streamlines (Speed + Direction + Gust intensity) */}
        {windLineCount > 0 && (
          <g
            transform={`rotate(${windTilt} 400 120)`}
            fill="none"
            stroke={palette.accentStreak}
            strokeLinecap="round"
          >
            {[
              { d: 'M60 74 Q165 62 275 74 T460 72', width: 1.5, delay: '0s' },
              { d: 'M240 108 Q360 98 485 110 T690 106', width: 1.8, delay: '0.75s' },
              { d: 'M120 144 Q240 134 360 146 T590 140', width: 1.4, delay: '1.45s' },
              { d: 'M390 60 Q505 50 615 62 T775 58', width: 1.9, delay: '0.4s' },
              { d: 'M45 122 Q190 112 315 124 T520 118', width: 2.0, delay: '1.1s' },
            ]
              .slice(0, windLineCount)
              .map((line) => (
                <path
                  key={line.d}
                  className="sdi-weather-wind-ribbon"
                  style={{ animationDelay: line.delay }}
                  d={line.d}
                  strokeWidth={line.width}
                />
              ))}
          </g>
        )}

        {/* Layer 5b: Storm Lightning Bolt */}
        {mood === 'storm' && (
          <path
            className="sdi-weather-lightning-bolt"
            d="M492 52 L472 94 L490 96 L466 142 L508 88 L488 86 Z"
            fill="#FDE68A"
          />
        )}
      </svg>

      {/* Layer 4b: Atmospheric Haze Veil when visibility is reduced */}
      {fogFactor > 0.25 && (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            background: `linear-gradient(180deg, rgba(226,232,240,${(fogFactor * 0.14).toFixed(2)}) 0%, rgba(241,245,249,${(fogFactor * 0.26).toFixed(2)}) 70%, rgba(226,232,240,${(fogFactor * 0.12).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Layer 5c: Storm Ambient Sky Flash */}
      {mood === 'storm' && (
        <Box
          className="sdi-weather-storm-flash"
          sx={{
            position: 'absolute',
            inset: 0,
            bgcolor: 'rgba(199, 210, 254, 0.24)',
          }}
        />
      )}

      {/* Layer 5d: CSS Falling Rain Streaks (GPU-accelerated) */}
      {dropCount > 0 &&
        RAIN_DROPS.slice(0, dropCount).map((drop) => (
          <Box
            key={drop.xPct}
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
              width: precip >= 4 ? 1.8 : 1.3,
              height: drop.len,
              borderRadius: '999px',
              bgcolor:
                mood === 'storm'
                  ? 'rgba(224, 242, 254, 0.72)'
                  : 'rgba(241, 245, 249, 0.64)',
            }}
          />
        ))}

      {/* Layer 6a: Contrast-preserving atmospheric scrim */}
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(125deg, rgba(15, 23, 42, 0.34) 0%, rgba(15, 23, 42, 0.14) 48%, rgba(15, 23, 42, 0.28) 100%)',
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
          stroke="rgba(255,255,255,0.85)"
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
          stroke="rgba(255,255,255,0.85)"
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
          d="M18 36h28a8.5 8.5 0 0 0 1.2-16.9A12 12 0 0 0 21.5 22 7.5 7.5 0 0 0 18 36Z"
          stroke="rgba(255,255,255,0.92)"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        <g className="sdi-weather-fog" stroke="rgba(255,255,255,0.85)" strokeWidth="2.3" strokeLinecap="round">
          <line x1="15" y1="44" x2="48" y2="44" />
          <line x1="20" y1="51" x2="44" y2="51" />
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
          fill="rgba(255,255,255,0.16)"
        />
        <g className="sdi-weather-sun-rays" stroke="rgba(255,255,255,0.94)" strokeWidth="2.3" strokeLinecap="round">
          <line x1="32" y1="10" x2="32" y2="15.5" />
          <line x1="32" y1="48.5" x2="32" y2="54" />
          <line x1="10" y1="32" x2="15.5" y2="32" />
          <line x1="48.5" y1="32" x2="54" y2="32" />
          <line x1="16.4" y1="16.4" x2="20.3" y2="20.3" />
          <line x1="43.7" y1="43.7" x2="47.6" y2="47.6" />
          <line x1="47.6" y1="16.4" x2="43.7" y2="20.3" />
          <line x1="20.3" y1="43.7" x2="16.4" y2="47.6" />
        </g>
      </svg>
    );
  }

  // Cloudy / Clear night (echoes the cloud+sun & cloud outline icons in Melbourne/Santiago)
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      {isNight ? (
        <path
          d="M44 17a10.5 10.5 0 0 0 11 11 10.5 10.5 0 1 1-11-11Z"
          stroke="rgba(255,255,255,0.9)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      ) : (
        <g>
          <circle cx="41" cy="23" r="7.5" stroke="rgba(255,255,255,0.92)" strokeWidth="2.2" />
          <g className="sdi-weather-sun-rays" stroke="rgba(255,255,255,0.88)" strokeWidth="1.9" strokeLinecap="round">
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
