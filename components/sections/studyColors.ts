// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Study color scheme "global hue, observed luminance/saturation": a value's
// hue comes from where it sits in the variable's GLOBAL range (read off the
// catalog colormap), while its lightness and saturation come from where it
// sits in the species' OBSERVED range, so a narrow-range species still shows
// variation. Both depend only on the value, so the whole scheme is one ramp
// over the observed range — usable as ordinary gradient stops (dotMin/dotMax =
// the observed range), no map changes needed.

type RGB = [number, number, number];

/** matplotlib's coolwarm sampled at 16 even stops (low -> high) — the study's
 * colormap for any temperature variable, whether or not the catalog pins it. */
export const COOLWARM_STOPS: RGB[] = [
  [58, 76, 192],
  [78, 105, 216],
  [100, 133, 235],
  [123, 158, 248],
  [146, 180, 254],
  [170, 198, 253],
  [192, 211, 245],
  [211, 219, 230],
  [229, 216, 208],
  [241, 202, 182],
  [246, 183, 156],
  [245, 160, 129],
  [237, 132, 103],
  [223, 100, 79],
  [204, 63, 57],
  [179, 3, 38],
];

const hexToRgb = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** 16-stop straight RGB ramp from `low` to `high` (`#rrggbb`). */
const twoColorStops = (low: string, high: string): RGB[] => {
  const a = hexToRgb(low);
  const b = hexToRgb(high);
  return Array.from({ length: 16 }, (_, i) =>
    [0, 1, 2].map((c) => Math.round(a[c] + (i / 15) * (b[c] - a[c]))),
  ) as RGB[];
};

const BROWN = '#8b5a2b';

/** matplotlib's YlGn sampled at 16 even stops over 0.2..1.0 (the pale-yellow
 * end, nearly white, is dropped so the low end doesn't vanish on a light
 * basemap). Stored dark green (low values) -> pale yellow-green (high values),
 * i.e. matplotlib's YlGn flipped; no red or blue. */
export const YLGN_STOPS: RGB[] = [
  [0, 69, 41],
  [0, 83, 47],
  [0, 99, 53],
  [9, 111, 58],
  [24, 123, 63],
  [39, 137, 70],
  [51, 153, 81],
  [64, 170, 92],
  [88, 182, 105],
  [111, 193, 116],
  [134, 204, 127],
  [157, 214, 136],
  [178, 223, 144],
  [197, 232, 154],
  [217, 240, 163],
  [229, 245, 172],
];

/** matplotlib's PRGn (ColorBrewer purple-green, diverging) sampled at 16 even
 * stops (low -> high) - the neutral colormap for temperature, matching the
 * diverging structure of its thematic coolwarm without red or blue. */
export const PRGN_STOPS: RGB[] = [
  [64, 0, 75],
  [100, 28, 112],
  [130, 65, 144],
  [153, 112, 171],
  [180, 147, 195],
  [206, 181, 215],
  [231, 212, 232],
  [242, 235, 242],
  [237, 245, 235],
  [217, 240, 211],
  [183, 226, 177],
  [141, 204, 139],
  [90, 174, 97],
  [48, 138, 69],
  [18, 103, 46],
  [0, 68, 27],
];

/** Grayscale, dark (low values) -> light (high values), over 0.10..0.85 of the
 * black-to-white range: pure black and white are dropped so the ends stay
 * visible on dark and light basemaps. No hue at all. */
export const GRAY_STOPS: RGB[] = [
  [26, 26, 26],
  [38, 38, 38],
  [51, 51, 51],
  [64, 64, 64],
  [77, 77, 77],
  [89, 89, 89],
  [102, 102, 102],
  [115, 115, 115],
  [128, 128, 128],
  [140, 140, 140],
  [153, 153, 153],
  [166, 166, 166],
  [179, 179, 179],
  [191, 191, 191],
  [204, 204, 204],
  [217, 217, 217],
];

/** viridis over 0.65..1.0 - the green -> yellow part (hue about 155 -> 60), cut
 * where viridis stops being teal/cyan so the low end can't read as "cold".
 * Sequential with monotonic lightness; no red, orange or blue. */
export const VIRIDIS_UPPER_STOPS: RGB[] = [
  [47, 180, 124],
  [56, 185, 119],
  [66, 190, 113],
  [78, 195, 107],
  [90, 200, 100],
  [103, 204, 92],
  [117, 208, 84],
  [132, 212, 75],
  [147, 215, 65],
  [162, 218, 55],
  [178, 221, 45],
  [194, 223, 35],
  [210, 226, 27],
  [226, 228, 24],
  [241, 229, 29],
  [253, 231, 37],
];

/** matplotlib's `summer` over its full range: teal-green -> pale yellow. */
export const SUMMER_STOPS: RGB[] = [
  [0, 128, 102],
  [17, 136, 102],
  [34, 144, 102],
  [51, 153, 102],
  [68, 162, 102],
  [85, 170, 102],
  [102, 178, 102],
  [119, 187, 102],
  [136, 195, 102],
  [153, 204, 102],
  [170, 212, 102],
  [187, 221, 102],
  [204, 230, 102],
  [221, 238, 102],
  [238, 246, 102],
  [255, 255, 102],
];

/** Per-variable thematic ramps (the `thematic` colormap): a metaphor for what
 * the variable is, low -> high. The control variable (cfvo, coarse soil
 * fragments) has no real metaphor, so its ramp is arbitrary on purpose. */
export const THEMATIC_STOPS: Record<string, RGB[]> = {
  bio1: COOLWARM_STOPS, // temperature: blue (cold) -> red (hot)
  cfvo: twoColorStops('#7a0177', '#fde0dd'), // control: arbitrary purple (dark, low) -> pale pink (light, high)
  scdur: twoColorStops(BROWN, '#ffffff'), // snow duration (days): brown -> white
  // annual precipitation: the Schloss lab pair with the largest water
  // association difference of all 1,848 (#ea1d1d -> #4dc7e8; endpoint ratings
  // 0.01 -> 0.86, lightness span 25)
  bio12: twoColorStops('#ea1d1d', '#4dc7e8'),
  // solar radiation: the Schloss lab pair with the largest sunshine association
  // difference of all 1,848 (#3b3b3b -> #fcdb42; endpoint ratings 0.01 -> 0.93,
  // lightness span 63)
  rsdsmean: twoColorStops('#3b3b3b', '#fcdb42'),
};

/** Per-variable override of the `neutral` colormap (default: viridis). */
export const NEUTRAL_STOPS: Record<string, RGB[]> = {
  // temperature: PRGn (purple low -> green high, diverging like its thematic
  // coolwarm), no red or blue
  bio1: PRGN_STOPS,
  // Same dark end and lightness span (63) as the thematic pair, but a weak
  // sunshine association at the light end (ratings 0.01 -> 0.34): #3b3b3b -> #73f5b0.
  rsdsmean: twoColorStops('#3b3b3b', '#73f5b0'),
  // Same dark end and lightness span (25) as the thematic pair, but no water
  // association at either end (ratings 0.01 -> 0.04): #ea1d1d -> #d5b811.
  bio12: twoColorStops('#ea1d1d', '#d5b811'),
};

/** The variables whose values are temperatures, i.e. the only ones the fixed
 * degrees-F `custom` / `custom2` bounds presets make sense for. */
export const TEMPERATURE_VARIABLE_IDS = ['bio1', 'bio5', 'bio6'];

/** Fixed temperatures (F) the `center` option can pin the colormap's middle to. */
export const CENTER_F = { zeroF: 0, freezingF: 32, fiftyF: 50 };

/** The `custom` / `custom2` bounds presets, in °F (the study's variables are
 * all temperatures); converted to °C when the study is shown in metric. They
 * apply to whichever variable is shown, not per variable. */
export const CUSTOM_BOUNDS_F = {
  custom: { min: -10, max: 80 },
  custom2: { min: 10, max: 70 },
};

/** One study color configuration — the experiment's independent variables.
 * - colormap: `thematic` (the variable's own metaphor ramp) or `neutral`
 *   (viridis, the same for every variable), as used by the study stages;
 *   also coolwarm, plain viridis, plasma or magma, `viridisUpper` (the green ->
 *   yellow part of viridis: sequential, perceptually uniform, no red/orange
 *   or blue/cyan hues), `summer` (matplotlib's green -> yellow), `gray` (dark = low -> light = high; no
 *   hue at all), `ylgn` (matplotlib's YlGn with its
 *   near-white end clipped so the lowest values stay visible on a light
 *   basemap; no red or blue hues), or `thematic` (a per-variable
 *   metaphor ramp, see THEMATIC_STOPS; temperatures stay coolwarm)
 * - bounds: which value range the colormap spans — the variable's global
 *   render min/max, the species' own observed range, or a fixed °F preset
 *   (`custom` -10..80, `custom2` 10..70; see CUSTOM_BOUNDS_F)
 * - observedLumSat: keep `bounds` for hue but let lightness/saturation span
 *   the species' observed range (see the module comment above)
 * - distributionAware: position on the color scale is the value's cumulative
 *   share of global area (area-weighted CDF, see studyDistributions.ts)
 *   within the chosen `bounds`, instead of linear in the value — so a
 *   temperature range holding 5x the area gets 5x the color
 * - center: pin the colormap's middle (e.g. coolwarm's white) at a fixed
 *   temperature (`zeroF` = 0 F, `freezingF` = 32 F, `fiftyF` = 50 F) and interpolate each side
 *   linearly out to the chosen bounds' min and max, instead of the middle
 *   falling at the bounds' midpoint. Temperature variables only; ignored if
 *   the temperature lies outside the bounds. Composes with distributionAware
 *   (the pin and the sides are then in cumulative-area space)
 * - lumSatChannels: which channels the observed range drives — `both`
 *   (lightness and saturation) or `saturation` only (lightness held constant)
 * - lumSatShape: how lightness/saturation run over that range — `sequential`
 *   (pale at the observed min -> vivid at the max) or `diverging` (intensity
 *   grows with distance from the center of `bounds` — the average of its min
 *   and max — so a species straddling the center is pale there and vivid at
 *   both extremes, while one entirely on one side of it runs sequentially
 *   away from the center) */
export type StudyScheme = {
  colormap:
    | 'coolwarm'
    | 'viridis'
    | 'plasma'
    | 'magma'
    | 'ylgn'
    | 'gray'
    | 'viridisUpper'
    | 'summer'
    | 'neutral'
    | 'thematic';
  bounds: 'global' | 'observed' | 'custom' | 'custom2';
  observedLumSat: boolean;
  distributionAware: boolean;
  center: 'none' | 'zeroF' | 'freezingF' | 'fiftyF';
  lumSatChannels: 'both' | 'saturation';
  lumSatShape: 'sequential' | 'diverging';
  /** Debug only: for thematic + global, blend this share (0..1) of the variable's
   * neutral colormap (spread over the species' observed range) into the
   * thematic color at the global position. 0 / unset = off. */
  neutralBlend?: number;
};

// Observed min -> pale/muted, observed max -> dark/vivid. Tweak to taste.
const LIGHTNESS_AT_OBSERVED_MIN = 0.85;
const LIGHTNESS_AT_OBSERVED_MAX = 0.4;
// Constant lightness when only saturation varies: the midpoint of the above.
const LIGHTNESS_SATURATION_ONLY =
  (LIGHTNESS_AT_OBSERVED_MIN + LIGHTNESS_AT_OBSERVED_MAX) / 2;
const SATURATION_AT_OBSERVED_MIN = 0.3;
const SATURATION_AT_OBSERVED_MAX = 0.95;
// Unique legend offsets need whole-percent spacing, so 21 stops (every 5%).
const STOP_COUNT = 21;
// Finer ramp for the distribution-aware scale, whose color changes are
// uneven (still whole-percent legend offsets, so at most 101 stops).
export const DISTRIBUTION_STOP_COUNT = 101;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

const rgbToHsl = ([r, g, b]: RGB): [number, number, number] => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / d + 6) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
};

const hslToRgb = (h: number, s: number, l: number): RGB => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + m) * 255)) as RGB;
};

/** Hue (degrees) of a colormap at position t in [0,1]. Interpolates between
 * neighboring stops' hues along the short arc, except where neighbors are far
 * apart (a diverging map's neutral middle, where hue flips cool<->warm):
 * there it snaps to the nearer stop instead of sweeping through unrelated
 * hues. */
const hueAt = (stops: RGB[], t: number): number => {
  const pos = clamp01(t) * (stops.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, stops.length - 1);
  const f = pos - lo;
  const h0 = rgbToHsl(stops[lo])[0];
  const h1 = rgbToHsl(stops[hi])[0];
  let diff = h1 - h0;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  if (Math.abs(diff) > 90) return f < 0.5 ? h0 : h1;
  return (h0 + diff * f + 360) % 360;
};

export type GlobalHueObservedLumSatInput = {
  /** The catalog colormap's stops (low -> high) that supply the hue. */
  globalStops: RGB[];
  globalMin: number;
  globalMax: number;
  observedMin: number;
  observedMax: number;
  shape: StudyScheme['lumSatShape'];
  channels: StudyScheme['lumSatChannels'];
  /** Maps a value to its 0..1 hue position (default: linear over the global
   * range). */
  hueAtValue?: (value: number) => number;
  stopCount?: number;
};

/** Linearly interpolated color of `stops` at position t in [0,1]. */
export const sampleStops = (stops: RGB[], t: number): RGB => {
  const pos = clamp01(t) * (stops.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, stops.length - 1);
  const f = pos - lo;
  return [0, 1, 2].map((c) =>
    Math.round(stops[lo][c] + f * (stops[hi][c] - stops[lo][c])),
  ) as RGB;
};

/** Distribution-aware ramp (low -> high over [min, max]): stop i's color is
 * `stops` sampled at position(value_i), with stops evenly spaced in value, so
 * the map's linear value->stop lookup reproduces the equalized scale. */
export const equalizedStops = (
  stops: RGB[],
  min: number,
  max: number,
  position: (value: number) => number,
): RGB[] =>
  Array.from({ length: DISTRIBUTION_STOP_COUNT }, (_, i) =>
    sampleStops(
      stops,
      position(min + (i / (DISTRIBUTION_STOP_COUNT - 1)) * (max - min)),
    ),
  );

/** Stops (low -> high over the OBSERVED range) for the scheme above. */
export const globalHueObservedLumSatStops = ({
  globalStops,
  globalMin,
  globalMax,
  observedMin,
  observedMax,
  shape,
  channels,
  hueAtValue,
  stopCount = STOP_COUNT,
}: GlobalHueObservedLumSatInput): RGB[] => {
  const globalSpan = globalMax - globalMin || 1;
  const center = (globalMin + globalMax) / 2;
  // The least-intense point: the center itself when the observed range
  // contains it, otherwise the observed end nearest to it (so a one-sided
  // species gets the full pale -> vivid sweep instead of all-vivid).
  const anchor = Math.min(Math.max(center, observedMin), observedMax);
  const farthest =
    Math.max(Math.abs(observedMin - anchor), Math.abs(observedMax - anchor)) ||
    1;
  return Array.from({ length: stopCount }, (_, i) => {
    const position = i / (stopCount - 1);
    const value = observedMin + position * (observedMax - observedMin);
    // 0 = least intense (pale/muted), 1 = most intense (dark/vivid).
    const local =
      shape === 'diverging'
        ? clamp01(Math.abs(value - anchor) / farthest)
        : position;
    const hue = hueAt(
      globalStops,
      hueAtValue ? hueAtValue(value) : (value - globalMin) / globalSpan,
    );
    const saturation =
      SATURATION_AT_OBSERVED_MIN +
      (SATURATION_AT_OBSERVED_MAX - SATURATION_AT_OBSERVED_MIN) * local;
    const lightness =
      channels === 'saturation'
        ? LIGHTNESS_SATURATION_ONLY
        : LIGHTNESS_AT_OBSERVED_MIN +
          (LIGHTNESS_AT_OBSERVED_MAX - LIGHTNESS_AT_OBSERVED_MIN) * local;
    return hslToRgb(hue, saturation, lightness);
  });
};
