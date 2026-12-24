// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  fetchOccurrenceSummary,
  fetchOccurrenceTile,
  type OccurrenceSummary,
  type ValueRange,
} from '@/data/apiOccurrenceTiles';
import { isAnnotationFilter } from '@/data/annotations';
import type {
  AnnotationCounts,
  ExtraVariableFilter,
  SpeciesOccurrence,
} from '@/data/types';
import {
  EMPTY_SNAPSHOT,
  OccurrenceTileLoader,
  type OccurrenceTileQuery,
} from '@/utils/occurrenceTileLoader';
import {
  OVERVIEW_TILE,
  visibleOccurrenceTiles,
  type OccurrenceViewport,
} from '@/utils/occurrenceTiles';
import { createFlag, type Flag } from '@/utils/flag';
import React from 'react';

/** Dots shown at once, including the margin around the screen. */
export const MAX_DOTS = 50_000;

/** Dragging a slice changes it every frame; wait for a pause. */
const SLICE_DEBOUNCE_MS = 150;

type UseOccurrenceTilesParams = {
  /** Undefined turns the hook off. */
  taxonId?: string;
  locationGid?: string | null;
  phenology?: string | null;
  startTimestamp?: number | null;
  endTimestamp?: number | null;
  variableId?: string | null;
  /** Environment slices, applied by the server to each visible tile. */
  slices?: ExtraVariableFilter[];
  unitSystem?: string | null;
};

type UseOccurrenceTilesResult = {
  occurrences: SpeciesOccurrence[];
  /** Changes when the taxon or a filter does, not when panning or slicing. */
  refitKey: string | null;
  /** True only while there is nothing to show yet. */
  loading: boolean;
  error: string | null;
  /** Null while the values on hand are for a different variable. */
  values: Map<string, number> | null;
  valueRange: ValueRange | null;
  phenologyCounts: Record<string, number> | null;
  annotationCounts: AnnotationCounts | null;
  /** Observations matching the slices, or null without any. */
  slicedCount: number | null;
  /** The selected phenology matches nothing under the other filters. */
  phenologyNoData: boolean;
  /** Set while dots are on their way. Changing it doesn't re-render. */
  pendingFlag: Flag;
  /** Call with every map movement. Doesn't re-render unless dots change. */
  onViewportChange: (viewport: OccurrenceViewport) => void;
};

/** Occurrences for taxa too large for useSpeciesOccurrences, fetched per map
 * tile. See OccurrenceTileLoader for how the visible set is managed. */
export function useOccurrenceTiles({
  taxonId,
  locationGid = null,
  phenology = null,
  startTimestamp = null,
  endTimestamp = null,
  variableId = null,
  slices = [],
  unitSystem = null,
}: UseOccurrenceTilesParams): UseOccurrenceTilesResult {
  const [snapshot, setSnapshot] = React.useState(EMPTY_SNAPSHOT);
  const loaderRef = React.useRef<OccurrenceTileLoader | null>(null);
  const viewKeyRef = React.useRef('[]');
  const movingRef = React.useRef(false);
  const [pendingFlag] = React.useState(createFlag);
  const loaderPendingRef = React.useRef(false);
  const latestSnapshotRef = React.useRef(EMPTY_SNAPSHOT);
  const renderedSnapshotRef = React.useRef(EMPTY_SNAPSHOT);
  const updatePending = React.useCallback(() => {
    pendingFlag.set(
      loaderPendingRef.current ||
        latestSnapshotRef.current !== renderedSnapshotRef.current,
    );
  }, [pendingFlag]);

  React.useEffect(() => {
    const loader = new OccurrenceTileLoader(
      (next) => {
        latestSnapshotRef.current = next;
        updatePending();
        // Interruptible, so rendering the page around the map can't stall a pan.
        React.startTransition(() => setSnapshot(next));
      },
      MAX_DOTS,
      (pending) => {
        loaderPendingRef.current = pending;
        updatePending();
      },
    );
    loaderRef.current = loader;
    return () => {
      loader.dispose();
      loaderRef.current = null;
      // Another taxon's dots are no placeholder for this one's.
      latestSnapshotRef.current = EMPTY_SNAPSHOT;
      setSnapshot(EMPTY_SNAPSHOT);
    };
  }, [taxonId, updatePending]);

  // Runs after the map's own effect has sent it the dots.
  React.useEffect(() => {
    renderedSnapshotRef.current = snapshot;
    updatePending();
  }, [snapshot, updatePending]);

  // Order doesn't matter to the server, so don't let it look like a change.
  const latestSliceKey = JSON.stringify(
    [...slices].sort((a, b) => a.variableId.localeCompare(b.variableId)),
  );
  const [sliceKey, setSliceKey] = React.useState(latestSliceKey);
  React.useEffect(() => {
    const timer = setTimeout(
      () => setSliceKey(latestSliceKey),
      SLICE_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [latestSliceKey]);

  const query = React.useMemo((): OccurrenceTileQuery | null => {
    if (!taxonId) return null;
    const activeSlices: ExtraVariableFilter[] = JSON.parse(sliceKey);
    const options = {
      location: locationGid,
      phenology,
      startTs: startTimestamp,
      endTs: endTimestamp,
      variableId,
      unitSystem,
    };
    const refitKey = JSON.stringify([
      taxonId,
      locationGid,
      phenology,
      startTimestamp,
      endTimestamp,
    ]);
    return {
      refitKey,
      datasetKey: `${refitKey}${sliceKey}${activeSlices.length ? unitSystem : ''}`,
      variableKey: JSON.stringify([variableId, unitSystem]),
      fetchTile: async (tile, detail, signal) => {
        const sliced = { ...options, detail, slices: activeSlices };
        const result = fetchOccurrenceTile(taxonId, tile, sliced, signal);
        if (!activeSlices.length || tile !== OVERVIEW_TILE) return result;
        // Colors keep the unsliced scale, so slicing doesn't recolor the map.
        const [own, unsliced] = await Promise.all([
          result,
          fetchOccurrenceTile(taxonId, tile, options, signal),
        ]);
        return { ...own, valueRange: unsliced.valueRange };
      },
    };
  }, [
    taxonId,
    locationGid,
    phenology,
    startTimestamp,
    endTimestamp,
    variableId,
    unitSystem,
    sliceKey,
  ]);

  React.useEffect(() => {
    loaderRef.current?.update(query, JSON.parse(viewKeyRef.current));
  }, [query]);

  const onViewportChange = React.useCallback((viewport: OccurrenceViewport) => {
    const tiles = visibleOccurrenceTiles(viewport);
    const viewKey = JSON.stringify(tiles);
    const moving = !!viewport.moving;
    // Most movements don't change which tiles are needed.
    if (viewKey === viewKeyRef.current && moving === movingRef.current) return;
    viewKeyRef.current = viewKey;
    movingRef.current = moving;
    loaderRef.current?.setView(tiles, moving);
  }, []);

  // Deliberately ignores the phenology filter: the dropdown has to keep
  // listing the other options. Annotations are counted per choice already.
  const annotations = isAnnotationFilter(phenology) ? phenology : null;
  const [summary, setSummary] = React.useState<OccurrenceSummary | null>(null);
  React.useEffect(
    () => setSummary(null),
    [taxonId, locationGid, startTimestamp, endTimestamp],
  );
  React.useEffect(() => {
    if (!taxonId) return;
    const controller = new AbortController();
    fetchOccurrenceSummary(
      taxonId,
      {
        location: locationGid,
        phenology: annotations,
        startTs: startTimestamp,
        endTs: endTimestamp,
      },
      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted) setSummary(result);
      })
      .catch(() => {
        // The map works without it; leave the count and options unset.
      });
    return () => controller.abort();
  }, [taxonId, locationGid, annotations, startTimestamp, endTimestamp]);

  const [slicedCount, setSlicedCount] = React.useState<number | null>(null);
  React.useEffect(() => {
    setSlicedCount(null);
    const activeSlices: ExtraVariableFilter[] = JSON.parse(sliceKey);
    if (!taxonId || !activeSlices.length) return;
    const controller = new AbortController();
    fetchOccurrenceSummary(
      taxonId,
      {
        location: locationGid,
        phenology,
        startTs: startTimestamp,
        endTs: endTimestamp,
        slices: activeSlices,
        unitSystem,
      },
      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted) setSlicedCount(result.count);
      })
      .catch(() => {
        // Only the count is missing; the slice itself still shows.
      });
    return () => controller.abort();
  }, [
    taxonId,
    locationGid,
    phenology,
    startTimestamp,
    endTimestamp,
    sliceKey,
    unitSystem,
  ]);

  const hasValues =
    query != null &&
    snapshot.datasetKey !== null &&
    snapshot.variableKey === query.variableKey;
  return {
    occurrences: snapshot.occurrences,
    refitKey: snapshot.refitKey,
    loading: query != null && snapshot.datasetKey === null,
    error: snapshot.error,
    values: hasValues ? snapshot.values : null,
    valueRange: hasValues ? snapshot.valueRange : null,
    slicedCount,
    phenologyCounts: summary?.phenologyCounts ?? null,
    annotationCounts: summary?.annotationCounts ?? null,
    phenologyNoData:
      phenology != null &&
      !annotations &&
      summary != null &&
      !summary.phenologyCounts[phenology],
    pendingFlag,
    onViewportChange,
  };
}
