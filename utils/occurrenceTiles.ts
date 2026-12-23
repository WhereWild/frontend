// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Must match util/occurrence_tiles.py's MAX_TILE_ZOOM: at this zoom a tile
 * holds every observation, so there is nothing finer to fetch. */
export const MAX_OCCURRENCE_TILE_ZOOM = 16;

/** A tilted or very large viewport drops to a coarser zoom past this. */
const MAX_VISIBLE_TILES = 64;

/** A tile can be thinned like a coarser (< 0) or finer (> 0) zoom's. Must match
 * util/occurrence_tiles.py's DETAILS. */
export const MIN_TILE_DETAIL = -2;

/** Also fetch this fraction of the viewport beyond each edge, so panning
 * reveals dots that are already there. */
const VIEWPORT_MARGIN = 0.25;

const MAX_MERCATOR_LATITUDE = 85.0511;

export type OccurrenceViewport = {
  north: number;
  south: number;
  east: number;
  west: number;
  /** In MapLibre's convention: the world is 512 * 2^zoom pixels wide. */
  zoom: number;
  /** [longitude, latitude] of a place in every tile on screen at this zoom,
   * margin included. A globe sends these: its box can span most of the world. */
  points?: [number, number][];
  /** More of the same movement will follow. */
  moving?: boolean;
};

export type TileCoord = { z: number; x: number; y: number };

export const OVERVIEW_TILE: TileCoord = { z: 0, x: 0, y: 0 };

function latitudeToTileY(latitude: number, tilesPerAxis: number): number {
  const clamped = Math.max(
    -MAX_MERCATOR_LATITUDE,
    Math.min(MAX_MERCATOR_LATITUDE, latitude),
  );
  const mercator = Math.asinh(Math.tan((clamped * Math.PI) / 180)) / Math.PI;
  const y = Math.floor(((1 - mercator) / 2) * tilesPerAxis);
  return Math.max(0, Math.min(tilesPerAxis - 1, y));
}

function tilesAtPoints(points: [number, number][], z: number): TileCoord[] {
  const n = 2 ** z;
  const tiles = new Map<number, TileCoord>();
  for (const [longitude, latitude] of points) {
    const column = Math.floor(((longitude + 180) / 360) * n);
    const x = ((column % n) + n) % n;
    const y = latitudeToTileY(latitude, n);
    tiles.set(x * n + y, { z, x, y });
  }
  // In the order of their position, so the same tiles always compare equal.
  return [...tiles.entries()].sort(([a], [b]) => a - b).map(([, tile]) => tile);
}

function tilesAtZoom(viewport: OccurrenceViewport, z: number): TileCoord[] {
  if (viewport.points?.length) return tilesAtPoints(viewport.points, z);
  const n = 2 ** z;
  const toColumn = (longitude: number) =>
    Math.floor(((longitude + 180) / 360) * n);
  // Bounds can cross the antimeridian either as east < west or as longitudes
  // beyond ±180, so walk unwrapped columns and wrap each one.
  const { north, south, west } = viewport;
  const east = viewport.east < west ? viewport.east + 360 : viewport.east;
  const marginX = (east - west) * VIEWPORT_MARGIN;
  const marginY = (north - south) * VIEWPORT_MARGIN;
  const firstColumn = toColumn(west - marginX);
  const columnCount = Math.min(n, toColumn(east + marginX) - firstColumn + 1);
  const firstRow = latitudeToTileY(north + marginY, n);
  const rowCount = latitudeToTileY(south - marginY, n) - firstRow + 1;

  const tiles: (TileCoord & { distance: number })[] = [];
  for (let i = 0; i < columnCount; i += 1) {
    const x = (((firstColumn + i) % n) + n) % n;
    for (let j = 0; j < rowCount; j += 1) {
      const distance = Math.hypot(
        i - (columnCount - 1) / 2,
        j - (rowCount - 1) / 2,
      );
      tiles.push({ z, x, y: firstRow + j, distance });
    }
  }
  // Center first: that's where the user is looking.
  return tiles
    .sort((a, b) => a.distance - b.distance)
    .map(({ x, y }) => ({ z, x, y }));
}

/** The occurrence tiles covering a viewport and a margin around it. Rounding
 * the zoom down draws each tile at 512-1024px, which puts its 128x128 thinning cells 4-8px apart. */
export function visibleOccurrenceTiles(
  viewport: OccurrenceViewport,
): TileCoord[] {
  let z = Math.max(
    0,
    Math.min(MAX_OCCURRENCE_TILE_ZOOM, Math.floor(viewport.zoom)),
  );
  let tiles = tilesAtZoom(viewport, z);
  while (tiles.length > MAX_VISIBLE_TILES && z > 0) {
    z -= 1;
    tiles = tilesAtZoom(viewport, z);
  }
  return tiles;
}
