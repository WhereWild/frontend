// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import React, { createContext, useContext, ReactNode } from 'react';
import { useAsyncStorageState } from '@/hooks/useAsyncStorageState';
import {
  type ColormapId,
  type CircularColormapId,
  COLORMAP_ORDER,
  CIRCULAR_COLORMAP_ORDER,
  DEFAULT_COLORMAP,
  DEFAULT_CIRCULAR_COLORMAP,
} from '@/components/sections/speciesOccurrenceMap/variableColors';
import { type CbMode } from '@/components/sections/speciesOccurrenceMap/cbColors';

export type UnitSystem = 'metric' | 'imperial';
export type ColorModeOverride = 'system' | 'light' | 'dark';

export function isUnitSystem(value: string): value is UnitSystem {
  return value === 'metric' || value === 'imperial';
}

export function isColorModeOverride(value: string): value is ColorModeOverride {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function isColormapId(value: string): value is ColormapId {
  return (COLORMAP_ORDER as string[]).includes(value);
}

export function isCircularColormapId(
  value: string,
): value is CircularColormapId {
  return (CIRCULAR_COLORMAP_ORDER as string[]).includes(value);
}

const CB_MODES: CbMode[] = ['colorblind', 'achromatopsia'];
export function isCbMode(value: string): value is CbMode {
  return (CB_MODES as string[]).includes(value);
}

// 'satellite' = Esri World Imagery in place of the standard basemap;
// 'variable' = the currently-selected GIS variable's own tiles at full
// opacity in place of the basemap, instead of the translucent overlay it's
// normally shown as — see SpeciesOccurrenceGlobeMap.html/
// SpeciesOccurrenceMap.html's basemap-mode toggle control.
export type BasemapMode = 'standard' | 'satellite' | 'variable';
const BASEMAP_MODES: BasemapMode[] = ['standard', 'satellite', 'variable'];
export function isBasemapMode(value: string): value is BasemapMode {
  return (BASEMAP_MODES as string[]).includes(value);
}

// A second, independent axis from BasemapMode — only meaningful while
// BasemapMode is 'standard' (satellite/variable each have exactly one
// look). A theme doesn't strictly need both a light and dark look (see
// STANDARD_THEME_STYLE_IDS in speciesOccurrenceMapHelpers.ts, which allows
// either half to be omitted) — 'voyager' (single-look, dropped) was cut for
// looking wrong specifically when the app was in dark mode, not because
// single-look themes are banned outright. 'default' is the CARTO Positron/
// Dark Matter pair; 'versatiles' is a WhereWild recolor of VersaTiles' real
// published 'Colorful' palette (Unlicense/public domain), dark generated
// algorithmically via VersaTiles' own invertLuminosity() transform;
// 'openfreemap' is a WhereWild recolor of OpenFreeMap's real 'bright'/
// 'dark' style JSON (github.com/hyperknot/openfreemap-styles, BSD-3-Clause,
// genuine unmodified OpenMapTiles schema — see that repo's own per-style
// LICENSE.md files). See config/gis/tile_styles/standard-*.json's metadata
// notes for each. Cycled via the in-map palette-icon control, shown only
// in 'standard' mode — see SpeciesOccurrenceMap.html's
// StandardThemeToggleControl.
export type StandardBasemapTheme = 'default' | 'versatiles' | 'openfreemap';
// Exported (not just used internally) so it's the single source of truth
// for cycle order everywhere a theme list is needed — the in-map toggle's
// N-way cycle (see getStandardThemeCycle in speciesOccurrenceMapHelpers.ts)
// and validation both read from this one array. Adding a theme means
// extending StandardBasemapTheme and this array, plus registering its
// backend style ids in speciesOccurrenceMapHelpers.ts's
// STANDARD_THEME_STYLE_IDS — nothing else should need a per-theme branch.
export const STANDARD_BASEMAP_THEMES: StandardBasemapTheme[] = [
  'default',
  'versatiles',
  'openfreemap',
];
export function isStandardBasemapTheme(
  value: string,
): value is StandardBasemapTheme {
  return (STANDARD_BASEMAP_THEMES as string[]).includes(value);
}

export type { CbMode };

type SettingsContextType = {
  region: string;
  setRegion: (v: string) => void;
  units: UnitSystem;
  setUnits: (v: UnitSystem) => void;
  language: string;
  setLanguage: (v: string) => void;
  colorModeOverride: ColorModeOverride;
  setColorModeOverride: (v: ColorModeOverride) => void;
  colormap: ColormapId;
  setColormap: (v: ColormapId) => void;
  circularColormap: CircularColormapId;
  setCircularColormap: (v: CircularColormapId) => void;
  cbMode: CbMode | null;
  setCbMode: (v: CbMode | null) => void;
  shapesEnabled: boolean;
  setShapesEnabled: (v: boolean) => void;
  markerOutlineEnabled: boolean;
  setMarkerOutlineEnabled: (v: boolean) => void;
  globeViewEnabled: boolean;
  setGlobeViewEnabled: (v: boolean) => void;
  terrainEnabled: boolean;
  setTerrainEnabled: (v: boolean) => void;
  basemapMode: BasemapMode;
  setBasemapMode: (v: BasemapMode) => void;
  standardBasemapTheme: StandardBasemapTheme;
  setStandardBasemapTheme: (v: StandardBasemapTheme) => void;
  localLat: number | null;
  setLocalLat: (v: number | null) => void;
  localLon: number | null;
  setLocalLon: (v: number | null) => void;
};

const SettingsContext = createContext<SettingsContextType | undefined>(
  undefined,
);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [region, setRegion] = useAsyncStorageState<string>(
    'settings.region',
    'utah',
  );
  const [units, setUnits] = useAsyncStorageState<UnitSystem>(
    'settings.units',
    'metric',
  );
  const [language, setLanguage] = useAsyncStorageState<string>(
    'settings.language',
    'en',
  );
  const [colorModeOverride, setColorModeOverride] =
    useAsyncStorageState<ColorModeOverride>(
      'settings.colorModeOverride',
      'system',
    );
  const [colormap, setColormap] = useAsyncStorageState<ColormapId>(
    'settings.colormap',
    DEFAULT_COLORMAP,
  );
  const [circularColormap, setCircularColormap] =
    useAsyncStorageState<CircularColormapId>(
      'settings.circularColormap',
      DEFAULT_CIRCULAR_COLORMAP,
    );
  const [cbMode, setCbModeRaw] = useAsyncStorageState<CbMode | null>(
    'settings.cbMode',
    null,
  );
  const setCbMode = (v: CbMode | null) => setCbModeRaw(v);
  const [shapesEnabled, setShapesEnabled] = useAsyncStorageState<boolean>(
    'settings.shapesEnabled',
    false,
  );
  const [markerOutlineEnabled, setMarkerOutlineEnabled] =
    useAsyncStorageState<boolean>('settings.markerOutlineEnabled', false);
  const [globeViewEnabled, setGlobeViewEnabled] = useAsyncStorageState<boolean>(
    'settings.globeViewEnabled',
    true,
  );
  const [terrainEnabled, setTerrainEnabled] = useAsyncStorageState<boolean>(
    'settings.terrainEnabled',
    true,
  );
  const [basemapMode, setBasemapMode] = useAsyncStorageState<BasemapMode>(
    'settings.basemapMode',
    'satellite',
  );
  const [standardBasemapTheme, setStandardBasemapTheme] =
    useAsyncStorageState<StandardBasemapTheme>(
      'settings.standardBasemapTheme',
      'default',
    );
  const [localLat, setLocalLat] = useAsyncStorageState<number | null>(
    'settings.localLat',
    null,
  );
  const [localLon, setLocalLon] = useAsyncStorageState<number | null>(
    'settings.localLon',
    null,
  );

  return (
    <SettingsContext.Provider
      value={{
        region,
        setRegion,
        units,
        setUnits,
        language,
        setLanguage,
        colorModeOverride,
        setColorModeOverride,
        colormap,
        setColormap,
        circularColormap,
        setCircularColormap,
        cbMode,
        setCbMode,
        shapesEnabled,
        setShapesEnabled,
        markerOutlineEnabled,
        setMarkerOutlineEnabled,
        globeViewEnabled,
        setGlobeViewEnabled,
        terrainEnabled,
        setTerrainEnabled,
        basemapMode,
        setBasemapMode,
        standardBasemapTheme,
        setStandardBasemapTheme,
        localLat,
        setLocalLat,
        localLon,
        setLocalLon,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used inside SettingsProvider');
  }
  return ctx;
}

export function useOptionalSettings() {
  return useContext(SettingsContext);
}
