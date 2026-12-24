// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { BACKEND_BASE, asRecord, fetchJsonOrThrow } from './apiShared';
import { serializeExtraFilters } from './apiEnvironmentHelpers';
import type {
  AnnotationCounts,
  ExtraVariableFilter,
  SpeciesOccurrence,
} from './types';
import type { TileCoord } from '@/utils/occurrenceTiles';

export type OccurrenceTileFilters = {
  location?: string | null;
  phenology?: string | null;
  startTs?: number | null;
  endTs?: number | null;
  /** Environment slices; an observation has to match all of them. */
  slices?: ExtraVariableFilter[];
  /** Units of the slices' bounds and of returned values. */
  unitSystem?: string | null;
};

export type OccurrenceTileOptions = OccurrenceTileFilters & {
  variableId?: string | null;
  detail?: number;
};

export type ValueRange = {
  min: number;
  max: number;
  q01: number;
  q99: number;
};

export type OccurrenceTile = {
  occurrences: SpeciesOccurrence[];
  /** catalogNumber -> value of the requested variable. */
  values: Map<string, number>;
  valueRange: ValueRange | null;
  /** How many dots this tile has at each detail, from MIN_TILE_DETAIL up. */
  detailCounts: number[];
};

export type OccurrenceSummary = {
  count: number;
  phenologyCounts: Record<string, number>;
  annotationCounts: AnnotationCounts;
};

/** Tile bodies are column-oriented; see main.py's _occurrence_tile_payload. */
type TilePayload = {
  catalog_numbers: string[];
  latitudes: number[];
  longitudes: number[];
  taxa: {
    taxon_id: string;
    scientific_name: string;
    common_name: string | null;
  }[];
  taxon_index: number[];
  media_urls: (string | null)[];
  media_attributions: (string | null)[];
  licenses: { url: string; label: string | null }[];
  license_index: (number | null)[];
  values?: (number | null)[];
  value_range?: ValueRange;
  detail_counts: number[];
};

function buildQuery(options: OccurrenceTileOptions): string {
  const params = new URLSearchParams();
  const slices = serializeExtraFilters(options.slices);
  const entries: [string, string | number | null | undefined][] = [
    ['location', options.location],
    ['phenology', options.phenology],
    ['start_ts', options.startTs],
    ['end_ts', options.endTs],
    ['variable', options.variableId],
    ['detail', options.detail],
    ['extra', slices],
    ['unit_system', options.variableId || slices ? options.unitSystem : null],
  ];
  for (const [key, value] of entries) {
    if (value != null && value !== '') params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function parseOccurrenceTile(payload: TilePayload): OccurrenceTile {
  const values = new Map<string, number>();
  const occurrences = payload.catalog_numbers.map((catalogNumber, i) => {
    const taxon = payload.taxa[payload.taxon_index[i]];
    const licenseIndex = payload.license_index[i];
    const license =
      licenseIndex != null ? payload.licenses[licenseIndex] : null;
    const value = payload.values?.[i];
    if (value != null) values.set(catalogNumber, value);
    return {
      catalogNumber,
      latitude: payload.latitudes[i],
      longitude: payload.longitudes[i],
      mediaUrl: payload.media_urls[i],
      mediaAttribution: payload.media_attributions[i],
      mediaLicense: license?.label ?? null,
      mediaLicenseUrl: license?.url ?? null,
      taxonId: taxon.taxon_id,
      scientificName: taxon.scientific_name,
      commonName: taxon.common_name,
    };
  });
  return {
    occurrences,
    values,
    valueRange: payload.value_range ?? null,
    detailCounts: payload.detail_counts,
  };
}

/** Observations for one map tile, thinned to what is legible at its zoom.
 * Works for a taxon of any size, unlike fetchSpeciesOccurrences. */
export async function fetchOccurrenceTile(
  taxonId: string | number,
  { z, x, y }: TileCoord,
  options: OccurrenceTileOptions,
  signal?: AbortSignal,
): Promise<OccurrenceTile> {
  const url = `${BACKEND_BASE}/species/${encodeURIComponent(String(taxonId))}/occurrences/tiles/${z}/${x}/${y}${buildQuery(options)}`;
  const payload = await fetchJsonOrThrow(
    url,
    `Failed to fetch observations for ${taxonId}`,
    signal ? { signal } : undefined,
  );
  return parseOccurrenceTile(payload as TilePayload);
}

export async function fetchOccurrenceSummary(
  taxonId: string | number,
  filters: OccurrenceTileFilters,
  signal?: AbortSignal,
): Promise<OccurrenceSummary> {
  const url = `${BACKEND_BASE}/species/${encodeURIComponent(String(taxonId))}/occurrences/summary${buildQuery(filters)}`;
  const payload = asRecord(
    await fetchJsonOrThrow(
      url,
      `Failed to fetch the observation summary for ${taxonId}`,
      signal ? { signal } : undefined,
    ),
  );
  return {
    count: typeof payload.count === 'number' ? payload.count : 0,
    phenologyCounts: asRecord(payload.phenology_counts) as Record<
      string,
      number
    >,
    annotationCounts: asRecord(payload.annotation_counts) as AnnotationCounts,
  };
}
