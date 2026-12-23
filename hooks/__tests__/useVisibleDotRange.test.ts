// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, renderHook } from '@testing-library/react-native';
import { createFlag } from '@/utils/flag';
import { useVisibleDotRange, visibleDotRange } from '../useVisibleDotRange';

const dot = (catalogNumber: number, longitude: number) => ({
  catalogNumber,
  latitude: 0,
  longitude,
});
const dots = [dot(1, 0), dot(2, 1), dot(3, 50)];
const values = new Map([
  ['1', 10],
  ['2', 10],
  ['3', 900],
]);
const near = { north: 5, south: -5, west: -5, east: 5, zoom: 4 };
const far = { north: 5, south: -5, west: 45, east: 55, zoom: 4 };
const empty = { north: 5, south: -5, west: 100, east: 110, zoom: 4 };

describe('visibleDotRange', () => {
  it('uses only the dots in view and in the slice', () => {
    expect(visibleDotRange(dots, values, near)).toEqual({ min: 10, max: 10 });
    expect(visibleDotRange(dots, values, null, [3])).toEqual({
      min: 900,
      max: 900,
    });
    expect(visibleDotRange(dots, values, empty)).toBeNull();
  });

  it('is not stretched by an outlier', () => {
    const many = Array.from({ length: 1001 }, (_, i) => dot(i, 0));
    const spread = new Map(many.map((d, i) => [String(d.catalogNumber), i]));
    spread.set('1000', 1e6);
    expect(visibleDotRange(many, spread, null)).toEqual({ min: 10, max: 990 });
  });
});

describe('useVisibleDotRange', () => {
  it('waits for the dots of a new view, and turns off', () => {
    const pendingFlag = createFlag();
    const base = { enabled: true, dots, values, pendingFlag };
    const { result, rerender } = renderHook(useVisibleDotRange, {
      initialProps: { ...base, bounds: near },
    });
    expect(result.current).toEqual({ min: 10, max: 10 });

    act(() => pendingFlag.set(true));
    rerender({ ...base, bounds: far });
    expect(result.current).toEqual({ min: 10, max: 10 });
    act(() => pendingFlag.set(false));
    expect(result.current).toEqual({ min: 900, max: 900 });

    // Nothing in view: nothing to recolor by.
    rerender({ ...base, bounds: empty });
    expect(result.current).toEqual({ min: 900, max: 900 });

    rerender({ ...base, enabled: false, bounds: far });
    expect(result.current).toBeNull();
  });
});
