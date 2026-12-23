// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { MapBounds } from '@/components/sections/SpeciesOccurrenceMap';
import { createFlag, type Flag } from '@/utils/flag';
import React from 'react';

export type DotRange = { min: number; max: number };

type Dot = {
  catalogNumber: number | string;
  latitude: number;
  longitude: number;
};

const NEVER = createFlag();

/** The values of the dots in view, from the 1st to the 99th percentile so a few
 * outliers can't flatten the colors. Null if no dot in view has a value. */
export function visibleDotRange(
  dots: Dot[],
  values: Map<string, number>,
  bounds: MapBounds | null,
  selected: (number | string)[] = [],
): DotRange | null {
  const wanted = selected.length ? new Set(selected.map(String)) : null;
  const inView: number[] = [];
  for (const dot of dots) {
    if (
      bounds &&
      (dot.latitude < bounds.south ||
        dot.latitude > bounds.north ||
        dot.longitude < bounds.west ||
        dot.longitude > bounds.east)
    ) {
      continue;
    }
    const id = String(dot.catalogNumber);
    if (wanted && !wanted.has(id)) continue;
    const value = values.get(id);
    if (value != null && Number.isFinite(value)) inView.push(value);
  }
  if (!inView.length) return null;
  const sorted = Float64Array.from(inView).sort();
  const at = (fraction: number) => {
    const index = fraction * (sorted.length - 1);
    const low = Math.floor(index);
    const high = Math.min(low + 1, sorted.length - 1);
    return sorted[low] + (index - low) * (sorted[high] - sorted[low]);
  };
  return { min: at(0.01), max: at(0.99) };
}

/** Auto-adapt for dots: the range to color them by, or null for the usual one.
 * Keeps the last range until the dots for a new view are all there. */
export function useVisibleDotRange({
  enabled,
  dots,
  values,
  bounds,
  selected,
  pendingFlag = NEVER,
}: {
  enabled: boolean;
  dots: Dot[];
  values: Map<string, number> | null;
  bounds: MapBounds | null;
  /** The dots in the current slice, if there is one. */
  selected?: (number | string)[];
  pendingFlag?: Flag;
}): DotRange | null {
  const [range, setRange] = React.useState<DotRange | null>(null);

  React.useEffect(() => {
    if (!enabled || !values) {
      setRange(null);
      return;
    }
    const update = () => {
      if (pendingFlag.get()) return;
      const next = visibleDotRange(dots, values, bounds, selected);
      if (!next) return;
      setRange((previous) =>
        previous?.min === next.min && previous.max === next.max
          ? previous
          : next,
      );
    };
    update();
    return pendingFlag.subscribe(update);
  }, [enabled, dots, values, bounds, selected, pendingFlag]);

  return enabled && values ? range : null;
}
