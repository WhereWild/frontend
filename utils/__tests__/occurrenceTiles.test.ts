// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  MAX_OCCURRENCE_TILE_ZOOM,
  visibleOccurrenceTiles,
} from '../occurrenceTiles';

describe('visibleOccurrenceTiles', () => {
  it('returns only the tiles a viewport touches', () => {
    expect(
      visibleOccurrenceTiles({
        north: 35,
        south: 25,
        east: -100,
        west: -110,
        zoom: 3.9,
      }),
    ).toEqual([{ z: 3, x: 1, y: 3 }]);
  });

  it.each([
    ['east < west', { west: 170, east: -170 }],
    ['east beyond 180', { west: 170, east: 190 }],
    ['west beyond -180', { west: -190, east: -170 }],
  ])('wraps across the antimeridian (%s)', (_name, lon) => {
    const tiles = visibleOccurrenceTiles({
      north: 20,
      south: 10,
      zoom: 3,
      ...lon,
    });
    expect(tiles.map((tile) => tile.x)).toEqual([7, 0]);
  });

  it('includes a margin so panning reveals dots that are already loaded', () => {
    const tiles = visibleOccurrenceTiles({
      north: 35,
      south: 25,
      east: -91,
      west: -110,
      zoom: 3,
    });
    expect(tiles.map((tile) => tile.x).sort()).toEqual([1, 2]);
  });

  it('never lists a tile twice when the view is wider than the world', () => {
    const tiles = visibleOccurrenceTiles({
      north: 85,
      south: -85,
      east: 400,
      west: -400,
      zoom: 1,
    });
    expect(tiles).toHaveLength(4);
    expect(new Set(tiles.map((tile) => `${tile.x}/${tile.y}`)).size).toBe(4);
  });

  it('uses coarser tiles instead of requesting an unbounded number', () => {
    const tiles = visibleOccurrenceTiles({
      north: 80,
      south: -80,
      east: 170,
      west: -170,
      zoom: 9,
    });
    expect(tiles.length).toBeLessThanOrEqual(64);
  });

  it('stops at the deepest zoom the server has', () => {
    const [tile] = visibleOccurrenceTiles({
      north: 35.0001,
      south: 35,
      east: -109.9999,
      west: -110,
      zoom: 21,
    });
    expect(tile.z).toBe(MAX_OCCURRENCE_TILE_ZOOM);
  });

  describe('with the points a globe shows', () => {
    const box = { north: 85, south: -85, east: 180, west: -180 };

    it('leaves out what the box covers but the screen does not', () => {
      const tiles = visibleOccurrenceTiles({
        ...box,
        zoom: 4.2,
        points: [
          [-110, 35],
          [-100, 35],
          [-80, 35],
        ],
      });
      expect(tiles).toEqual([
        { z: 4, x: 3, y: 6 },
        { z: 4, x: 4, y: 6 },
      ]);
    });

    it('lists the same tiles in the same order wherever the points are', () => {
      const points: [number, number][] = [
        [175, 10],
        [-175, 10],
        [190, -10],
      ];
      const tiles = visibleOccurrenceTiles({ ...box, zoom: 3, points });
      expect(tiles).toHaveLength(3);
      expect(
        visibleOccurrenceTiles({ ...box, zoom: 3, points: points.reverse() }),
      ).toEqual(tiles);
    });

    it('falls back to the box when no point is on the globe', () => {
      expect(
        visibleOccurrenceTiles({ ...box, zoom: 1, points: [] }),
      ).toHaveLength(4);
    });
  });
});
