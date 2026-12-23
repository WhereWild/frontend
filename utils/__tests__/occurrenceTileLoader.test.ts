// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { OccurrenceTile } from '@/data/apiOccurrenceTiles';
import {
  OccurrenceTileLoader,
  type OccurrenceTileSnapshot,
} from '../occurrenceTileLoader';
import type { TileCoord } from '../occurrenceTiles';

const WEST = { z: 1, x: 0, y: 0 };
const EAST = { z: 1, x: 1, y: 0 };
const tileName = (t: TileCoord) => `${t.z}/${t.x}/${t.y}`;

const makeTile = (ids: string[], value?: number): OccurrenceTile => ({
  occurrences: ids.map((id) => ({
    catalogNumber: id,
    latitude: 1,
    longitude: 1,
  })),
  values: new Map(value == null ? [] : ids.map((id) => [id, value])),
  valueRange: null,
  detailCounts: Array(7).fill(ids.length),
});

const POINTS: Record<string, string[]> = {
  '0/0/0': ['a'],
  '1/0/0': ['a', 'b'],
  '1/1/0': ['c'],
};

describe('OccurrenceTileLoader', () => {
  let snapshots: OccurrenceTileSnapshot[];
  let loader: OccurrenceTileLoader;
  let requested: string[];
  let failing: Set<string>;

  const query = (datasetKey = 'taxon', value?: number) => ({
    datasetKey,
    refitKey: datasetKey.split('/')[0],
    variableKey: String(value),
    fetchTile: async (tile: TileCoord) => {
      requested.push(tileName(tile));
      if (failing.has(tileName(tile))) throw new Error('offline');
      return makeTile(POINTS[tileName(tile)], value);
    },
  });
  const latest = () => snapshots[snapshots.length - 1];
  const ids = () => latest().occurrences.map((occ) => occ.catalogNumber);
  const settle = () => jest.advanceTimersByTimeAsync(10_000);

  beforeEach(() => {
    jest.useFakeTimers();
    snapshots = [];
    requested = [];
    failing = new Set();
    loader = new OccurrenceTileLoader(
      (snapshot) => snapshots.push(snapshot),
      100,
    );
  });

  afterEach(() => {
    loader.dispose();
    jest.useRealTimers();
  });

  it('shows the whole-taxon overview before the map has reported a view', async () => {
    loader.update(query(), []);
    await settle();
    expect(requested).toEqual(['0/0/0']);
    expect(ids()).toEqual(['a']);
  });

  it('says it is pending until the dots are in place', async () => {
    const states: boolean[] = [];
    loader = new OccurrenceTileLoader(
      () => {},
      100,
      (pending) => states.push(pending),
    );
    loader.update(query(), [WEST]);
    expect(states[states.length - 1]).toBe(true);
    await settle();
    expect(states[states.length - 1]).toBe(false);
    loader.setView([EAST]);
    expect(states[states.length - 1]).toBe(true);
    await settle();
    expect(states[states.length - 1]).toBe(false);
  });

  it('fetches only tiles it does not already have', async () => {
    loader.update(query(), [WEST]);
    await settle();
    requested = [];
    loader.update(query(), [WEST, EAST]);
    await settle();
    expect(requested).toEqual(['1/1/0']);
    expect(ids().sort()).toEqual(['a', 'b', 'c']);
  });

  it('keeps points on the map when a tile fails', async () => {
    loader.update(query(), [WEST]);
    await settle();
    failing.add('1/1/0');
    loader.update(query(), [EAST]);
    await settle();
    expect(ids()).toEqual(expect.arrayContaining(['a', 'b']));
    expect(latest().error).toBeNull();
  });

  it('switches variables in one update without replacing the points', async () => {
    loader.update(query('taxon', 1), [WEST]);
    await settle();
    const before = latest().occurrences;
    snapshots = [];
    loader.update(query('taxon', 2), [WEST]);
    await settle();
    expect(snapshots).toHaveLength(1);
    expect(latest().occurrences).toBe(before);
    expect(latest().values.get('b')).toBe(2);
  });

  it('drops the previous points when the filters change', async () => {
    loader.update(query('taxon'), [WEST]);
    await settle();
    loader.update(query('taxon+filter'), [EAST]);
    await settle();
    expect(latest().datasetKey).toBe('taxon+filter');
    expect(ids()).toEqual(['c']);
  });

  it('applies a slice in one update once every visible tile has it', async () => {
    loader.update(query('taxon'), [WEST, EAST]);
    await settle();
    snapshots = [];
    loader.update(query('taxon/slice'), [EAST]);
    await settle();
    expect(snapshots).toHaveLength(1);
    expect(latest().refitKey).toBe('taxon');
    expect(ids()).toEqual(['c']);
  });

  it('loads tiles while the map is still moving', async () => {
    loader.update(query(), []);
    await settle();
    requested = [];
    for (let i = 0; i < 5; i += 1) {
      loader.setView(i % 2 ? [WEST] : [WEST, EAST]);
      await jest.advanceTimersByTimeAsync(30);
    }
    expect(requested).toContain('1/0/0');
  });

  it('leaves the dots alone until the map stops moving', async () => {
    loader.update(query(), [WEST]);
    await settle();
    snapshots = [];
    loader.setView([EAST], true);
    await settle();
    expect(requested).toContain('1/1/0');
    expect(snapshots).toHaveLength(0);
    // The next notch of a mouse wheel.
    loader.setView([EAST], false);
    await jest.advanceTimersByTimeAsync(100);
    loader.setView([EAST], true);
    await settle();
    expect(snapshots).toHaveLength(0);
    loader.setView([EAST], false);
    await settle();
    expect(snapshots).toHaveLength(1);
    expect(ids()).toEqual(['c']);
  });

  it('leaves out dots when even the coarsest detail has too many', async () => {
    const all = Array.from({ length: 1000 }, (_, i) => String(4_000_000 + i));
    const dense = {
      ...query(),
      fetchTile: async (tile: TileCoord) => makeTile(tile.z ? all : ['a']),
    };
    loader.update(dense, [WEST]);
    await settle();
    expect(ids().length).toBeGreaterThan(80);
    expect(ids().length).toBeLessThan(120);
  });

  describe('detail', () => {
    // Twice the budget of 100 may be loaded, and the excess left out.
    const COUNTS = [5, 20, 60, 150, 190, 300, 900];
    let details: number[];
    const dense = () => ({
      ...query(),
      fetchTile: async (tile: TileCoord, detail: number) => {
        if (tile.z > 0) details.push(detail);
        const n = COUNTS[detail + 2];
        const first = 4_000_000 + tile.x * 1000;
        return {
          ...makeTile(Array.from({ length: n }, (_, i) => String(first + i))),
          detailCounts: COUNTS,
        };
      },
    });

    it('goes over the budget a bit, and leaves out the excess', async () => {
      details = [];
      loader.update(dense(), [WEST]);
      await settle();
      expect(details).toEqual([-2, 2]);
      expect(ids().length).toBeGreaterThan(80);
      expect(ids().length).toBeLessThan(120);

      // Two such tiles hold 380: too many, so step back.
      loader.setView([WEST, EAST]);
      await settle();
      expect(details[details.length - 1]).toBe(0);
    });

    it('replaces the dots once when zooming in', async () => {
      details = [];
      loader.update(dense(), [WEST]);
      await settle();
      snapshots = [];
      loader.setView([
        { z: 2, x: 0, y: 0 },
        { z: 2, x: 1, y: 0 },
      ]);
      await settle();
      expect(snapshots).toHaveLength(1);
    });

    it('never shows fewer dots on the way to more detail', async () => {
      details = [];
      loader.update(dense(), [EAST]);
      await settle();
      snapshots = [];
      // Zooming out starts over at the coarsest detail.
      loader.setView([{ z: 0, x: 0, y: 0 }]);
      await settle();
      expect(snapshots.length).toBeGreaterThan(0);
      snapshots.forEach((s) =>
        expect(s.occurrences.length).toBeGreaterThan(80),
      );
    });
  });

  it('ignores a response for filters that are no longer selected', async () => {
    let finishOld: (tile: OccurrenceTile) => void = () => {};
    loader.update(
      {
        ...query('old'),
        fetchTile: () =>
          new Promise((resolve) => {
            finishOld = resolve;
          }),
      },
      [],
    );
    loader.update(query('new'), []);
    await settle();
    finishOld(makeTile(['stale']));
    await settle();
    expect(ids()).toEqual(['a']);
  });

  it('reports an error only when there is nothing to show', async () => {
    failing.add('0/0/0');
    loader.update(query(), []);
    await settle();
    expect(latest().error).toBe('offline');
    expect(latest().occurrences).toEqual([]);
  });
});
