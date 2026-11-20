// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SpeciesOccurrence } from '@/data/types';

export type ExtremeTarget = 'highest' | 'lowest';

export type StudyPoint = {
  catalogNumber: string;
  lat: number;
  lon: number;
  /** The variable's value at this observation (display units), when known. */
  value: number | null;
};

export type StudySelection = {
  selected: StudyPoint;
  /** The observation that is actually the target extreme, when computable. */
  truth: StudyPoint | null;
  /** |selected - truth| in the variable's display units. */
  valueDiff: number | null;
  /** Great-circle distance from the selected observation to the truth one. */
  distanceKm: number | null;
  /** How many displayed dots have a value more extreme than the selected one
   * (0 = it is the extreme, tied dots count as equally good), the number of
   * displayed dots with a value, and the rank as a share of the dots
   * (rank / (dotCount - 1); 0 = best, 1 = the opposite extreme). */
  rank: number | null;
  dotCount: number | null;
  rankError: number | null;
};

const EARTH_RADIUS_KM = 6371;

export const haversineKm = (
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number => {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
};

/** The observation with the highest or lowest value. */
export const findTruth = (
  occurrences: SpeciesOccurrence[],
  values: Map<string, number> | null,
  target: ExtremeTarget,
): StudyPoint | null => {
  if (!values) return null;
  let best: StudyPoint | null = null;
  for (const occ of occurrences) {
    const key = String(occ.catalogNumber);
    const value = values.get(key);
    if (value == null) continue;
    const better =
      best == null ||
      (target === 'highest'
        ? value > (best.value as number)
        : value < (best.value as number));
    if (better) {
      best = {
        catalogNumber: key,
        lat: occ.latitude,
        lon: occ.longitude,
        value,
      };
    }
  }
  return best;
};

/** Rank of `selected` among the displayed dots' values for this target. */
const rankAmong = (
  selected: StudyPoint,
  values: number[],
  target: ExtremeTarget,
) => {
  if (selected.value == null || values.length < 2) {
    return { rank: null, dotCount: values.length || null, rankError: null };
  }
  const selectedValue = selected.value;
  const rank = values.filter((v) =>
    target === 'highest' ? v > selectedValue : v < selectedValue,
  ).length;
  return {
    rank,
    dotCount: values.length,
    rankError: rank / (values.length - 1),
  };
};

export const scoreSelection = (
  selected: StudyPoint,
  truth: StudyPoint | null,
  ranking?: { values: number[]; target: ExtremeTarget },
): StudySelection => ({
  selected,
  truth,
  ...(ranking
    ? rankAmong(selected, ranking.values, ranking.target)
    : { rank: null, dotCount: null, rankError: null }),
  valueDiff:
    truth && selected.value != null && truth.value != null
      ? Math.abs(selected.value - truth.value)
      : null,
  distanceKm: truth ? haversineKm(selected, truth) : null,
});
