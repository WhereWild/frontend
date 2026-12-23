// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { OccurrenceTile, ValueRange } from '@/data/apiOccurrenceTiles';
import type { SpeciesOccurrence } from '@/data/types';
import {
  MIN_TILE_DETAIL,
  OVERVIEW_TILE,
  type TileCoord,
} from './occurrenceTiles';

const MAX_CACHED_TILES = 256;
/** Limits how often a moving map starts new requests. */
const VIEW_LOAD_INTERVAL_MS = 60;
/** Groups tiles that land together into one map update. */
const PUBLISH_BATCH_MS = 150;
/** A wheel zoom is a series of short movements; don't redraw between them. */
const SETTLE_MS = 200;
/** A new view replaces the dots in one go, unless it takes longer than this. */
const PARTIAL_VIEW_AFTER_MS = 1500;
/** Each detail has about 4 times the dots of the one before. Loading one that
 * is this much over the budget, and leaving out the excess, keeps the density
 * from jumping by as much when zooming. */
const MAX_OVERLOAD = 2;
const RETRY_DELAYS_MS = [1000, 3000];

export type OccurrenceTileQuery = {
  /** Identifies WHICH observations match: taxon, filters and slices. */
  datasetKey: string;
  /** Like datasetKey, without the slices: changes when the map should refit. */
  refitKey: string;
  /** Identifies the value attached to each: variable plus units. */
  variableKey: string;
  fetchTile: (
    tile: TileCoord,
    detail: number,
    signal: AbortSignal,
  ) => Promise<OccurrenceTile>;
};

export type OccurrenceTileSnapshot = {
  /** Null until the first overview arrives. */
  datasetKey: string | null;
  refitKey: string | null;
  variableKey: string | null;
  /** Same array reference for as long as the set of points is unchanged. */
  occurrences: SpeciesOccurrence[];
  values: Map<string, number>;
  /** From the whole-taxon overview, so colors don't shift while panning. */
  valueRange: ValueRange | null;
  error: string | null;
};

export const EMPTY_SNAPSHOT: OccurrenceTileSnapshot = {
  datasetKey: null,
  refitKey: null,
  variableKey: null,
  occurrences: [],
  values: new Map(),
  valueRange: null,
  error: null,
};

const tileId = ({ z, x, y }: TileCoord) => `${z}/${x}/${y}`;
const queryId = (q: OccurrenceTileQuery) => `${q.datasetKey}|${q.variableKey}`;

function samePoints(a: SpeciesOccurrence[], b: SpeciesOccurrence[]): boolean {
  return (
    a.length === b.length &&
    a.every((occ, i) => occ.catalogNumber === b[i].catalogNumber)
  );
}

/** A number from 0 to 1 that is always the same for an observation. */
function rank({ catalogNumber }: SpeciesOccurrence): number {
  return (Math.imul(Number(catalogNumber), 2654435761) >>> 0) / 2 ** 32;
}

/**
 * Decides which occurrence tiles to fetch and what the map should show while
 * they load. The z0 overview always loads first: it is small, covers the whole
 * taxon, and gives the map something to frame.
 *
 * It then picks one detail for the whole view, so density differences on the map
 * are real. If that has more than `maxDots`, an even share of each tile's dots
 * is left out.
 *
 * Points are only taken off the map once their replacements have arrived, and
 * never because a request failed.
 */
export class OccurrenceTileLoader {
  private query: OccurrenceTileQuery | null = null;
  private view: TileCoord[] = [];
  /** Starts with the least; its counts tell how much more fits. */
  private detail = MIN_TILE_DETAIL;
  private moving = false;
  private disposed = false;
  private viewChangedAt = 0;
  private snapshot = EMPTY_SNAPSHOT;
  /** Insertion order doubles as recency. */
  private cache = new Map<string, OccurrenceTile>();
  private inFlight = new Map<string, AbortController>();
  private failed = new Set<string>();
  private loadTimer: ReturnType<typeof setTimeout> | null = null;
  private publishTimer: ReturnType<typeof setTimeout> | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly onChange: (snapshot: OccurrenceTileSnapshot) => void,
    private readonly maxDots: number,
    /** Told whether anything is still to be loaded or shown. */
    private readonly onPendingChange: (pending: boolean) => void = () => {},
  ) {}

  update(query: OccurrenceTileQuery | null, view: TileCoord[]): void {
    this.apply(query, view);
    this.reportPending();
  }

  private apply(query: OccurrenceTileQuery | null, view: TileCoord[]): void {
    // The detail was chosen for other dots, or for tiles of another size.
    if (
      query?.datasetKey !== this.query?.datasetKey ||
      view[0]?.z !== this.view[0]?.z
    ) {
      this.detail = MIN_TILE_DETAIL;
    }
    if (view !== this.view) this.viewChangedAt = Date.now();
    this.query = query;
    this.view = view;
    this.failed.clear();
    if (!query) {
      this.clearTimer('loadTimer');
      this.abortAllExcept(new Set());
      this.clearTimer('publishTimer');
      if (this.snapshot !== EMPTY_SNAPSHOT) this.emit(EMPTY_SNAPSHOT);
      return;
    }

    this.abortAllExcept(
      new Set([
        this.key(OVERVIEW_TILE, 0),
        ...view.map((tile) => this.key(tile)),
      ]),
    );
    if (!this.cached(OVERVIEW_TILE, 0)) {
      void this.load(OVERVIEW_TILE, 0);
      return;
    }
    // Everything may be cached already, at a finer detail than it starts with.
    this.adjustDetail();
    this.publish();
    // Not restarted by later calls: a map in constant motion still loads.
    this.loadTimer ??= setTimeout(() => {
      this.loadTimer = null;
      this.loadView();
      this.adjustDetail();
      this.publish();
      this.reportPending();
    }, VIEW_LOAD_INTERVAL_MS);
  }

  /** While the map is moving, tiles load but its dots stay as they are:
   * redrawing them would make the movement stutter. */
  setView(view: TileCoord[], moving = false): void {
    this.clearTimer('settleTimer');
    if (moving) this.moving = true;
    else if (this.moving) {
      this.settleTimer = setTimeout(() => {
        this.settleTimer = null;
        this.moving = false;
        this.publish();
        this.reportPending();
      }, SETTLE_MS);
    }
    this.update(this.query, view);
  }

  dispose(): void {
    this.query = null;
    this.clearTimer('settleTimer');
    this.clearTimer('loadTimer');
    this.clearTimer('publishTimer');
    this.abortAllExcept(new Set());
    this.reportPending();
    this.disposed = true;
  }

  private key(tile: TileCoord, detail = this.detail): string {
    return this.query ? `${queryId(this.query)}|${tileId(tile)}|${detail}` : '';
  }

  private cached(
    tile: TileCoord,
    detail = this.detail,
  ): OccurrenceTile | undefined {
    const key = this.key(tile, detail);
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
    }
    return hit;
  }

  private loadView(): void {
    for (const tile of this.view) {
      if (!this.cached(tile)) void this.load(tile);
    }
  }

  /** Once the whole view is in, moves to the detail that suits it. */
  private adjustDetail(): void {
    const tiles = this.view.flatMap((tile) => this.cached(tile) ?? []);
    if (!tiles.length || tiles.length < this.view.length) return;
    const totals = tiles[0].detailCounts.map((_, i) =>
      tiles.reduce((sum, tile) => sum + tile.detailCounts[i], 0),
    );
    const current = this.detail - MIN_TILE_DETAIL;
    const limit = this.maxDots * MAX_OVERLOAD;
    let best = 0;
    totals.forEach((total, i) => {
      // Strictly more: detail that adds no dots isn't worth a request.
      if (total > totals[best] && total <= limit) {
        best = i;
      }
    });
    const tooMany = totals[current] > limit;
    if (!tooMany && totals[best] <= totals[current]) return;
    this.detail = best + MIN_TILE_DETAIL;
    this.loadView();
  }

  private async load(tile: TileCoord, detail = this.detail): Promise<void> {
    await this.fetchTile(tile, detail);
    this.reportPending();
  }

  private async fetchTile(tile: TileCoord, detail: number): Promise<void> {
    const { query } = this;
    const key = this.key(tile, detail);
    if (!query || this.inFlight.has(key)) return;
    const controller = new AbortController();
    this.inFlight.set(key, controller);
    let result: OccurrenceTile | null = null;
    let message = 'Failed to load observations.';

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
      try {
        result = await query.fetchTile(tile, detail, controller.signal);
        break;
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof Error) message = error.message;
        if (attempt < RETRY_DELAYS_MS.length) {
          await new Promise((resolve) =>
            setTimeout(resolve, RETRY_DELAYS_MS[attempt]),
          );
        }
      }
      if (controller.signal.aborted) return;
    }
    if (controller.signal.aborted) return;
    this.inFlight.delete(key);

    const isOverview = key === this.key(OVERVIEW_TILE, 0);
    if (!result) {
      this.failed.add(key);
      if (isOverview) {
        const { snapshot } = this;
        const canKeepPoints =
          snapshot.datasetKey === query.datasetKey && !snapshot.error;
        this.emit({
          ...EMPTY_SNAPSHOT,
          ...this.keys(query),
          occurrences: canKeepPoints ? snapshot.occurrences : [],
          error: canKeepPoints ? null : message,
        });
        return;
      }
    } else {
      this.cache.set(key, result);
      while (this.cache.size > MAX_CACHED_TILES) {
        this.cache.delete(this.cache.keys().next().value as string);
      }
    }

    if (isOverview) {
      this.publish();
      this.loadView();
      this.adjustDetail();
      this.publish();
    } else if (!this.publishTimer) {
      this.publishTimer = setTimeout(() => {
        this.publishTimer = null;
        // First, so a view on its way to more detail doesn't flash sparse.
        this.adjustDetail();
        this.publish();
        this.reportPending();
      }, PUBLISH_BATCH_MS);
    }
  }

  private reportPending(): void {
    if (this.disposed) return;
    this.onPendingChange(
      this.inFlight.size > 0 ||
        !!(this.loadTimer || this.publishTimer || this.settleTimer),
    );
  }

  private publish(): void {
    const { query, snapshot } = this;
    const overview = query && this.cached(OVERVIEW_TILE, 0);
    if (!query || !overview) return;

    const loaded = this.view.flatMap((tile) => this.cached(tile) ?? []);
    const complete = this.view.length > 0 && loaded.length === this.view.length;
    const isPending =
      !complete && this.view.some((tile) => !this.isSettled(tile));
    const sameDataset = snapshot.datasetKey === query.datasetKey;
    const sameVariable = snapshot.variableKey === query.variableKey;
    if (this.moving && sameDataset && sameVariable) return;
    // Wait and change the dots in one go: showing new ones among the old looks
    // like a flicker. Only filters that move the map need the overview at once.
    const inPlace = snapshot.refitKey === query.refitKey;
    const isSlow = Date.now() - this.viewChangedAt > PARTIAL_VIEW_AFTER_MS;
    if (inPlace && isPending && !(sameDataset && sameVariable && isSlow)) {
      return;
    }

    const points = new Map<string, SpeciesOccurrence>();
    const values = new Map<string, number>();
    const add = (
      occurrences: SpeciesOccurrence[],
      from: Map<string, number>,
    ) => {
      for (const occ of occurrences) points.set(String(occ.catalogNumber), occ);
      from.forEach((value, key) => values.set(key, value));
    };
    if (!complete) {
      if (sameDataset) {
        add(snapshot.occurrences, sameVariable ? snapshot.values : new Map());
      }
      add(overview.occurrences, overview.values);
      for (const tile of this.view) {
        const ancestor = !this.cached(tile) && this.cachedAncestor(tile);
        if (ancestor) add(ancestor.occurrences, ancestor.values);
      }
    }
    const total = loaded.reduce(
      (sum, tile) => sum + tile.occurrences.length,
      0,
    );
    const share = this.maxDots / total;
    for (const tile of loaded) {
      add(
        share < 1
          ? tile.occurrences.filter((occ) => rank(occ) < share)
          : tile.occurrences,
        tile.values,
      );
    }

    const occurrences = [...points.values()];
    const unchanged =
      sameDataset && samePoints(snapshot.occurrences, occurrences);
    if (unchanged && sameVariable && !snapshot.error) return;
    this.emit({
      ...this.keys(query),
      occurrences: unchanged ? snapshot.occurrences : occurrences,
      values,
      valueRange: overview.valueRange,
      error: null,
    });
  }

  /** Coarser dots already on hand for an area whose own tile isn't. */
  private cachedAncestor({ z, x, y }: TileCoord): OccurrenceTile | undefined {
    for (let up = 0; up < z; up += 1) {
      const tile = { z: z - up, x: x >> up, y: y >> up };
      const hit = this.cached(tile) ?? this.cached(tile, 0);
      if (hit) return hit;
    }
    return undefined;
  }

  private isSettled(tile: TileCoord): boolean {
    const key = this.key(tile);
    return this.cache.has(key) || this.failed.has(key);
  }

  private keys({ datasetKey, refitKey, variableKey }: OccurrenceTileQuery) {
    return { datasetKey, refitKey, variableKey };
  }

  private emit(snapshot: OccurrenceTileSnapshot): void {
    this.snapshot = snapshot;
    this.onChange(snapshot);
  }

  private abortAllExcept(wanted: Set<string>): void {
    this.inFlight.forEach((controller, key) => {
      if (wanted.has(key)) return;
      controller.abort();
      this.inFlight.delete(key);
    });
  }

  private clearTimer(name: 'loadTimer' | 'publishTimer' | 'settleTimer'): void {
    if (this[name]) clearTimeout(this[name]);
    this[name] = null;
  }
}
