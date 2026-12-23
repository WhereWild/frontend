// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, render } from '@testing-library/react-native';
import { MapLoadingIndicator } from '@/components/sections/speciesOccurrenceMap/MapLoadingIndicator';
import { createFlag } from '@/utils/flag';
import React from 'react';

describe('MapLoadingIndicator', () => {
  const iframeRef = { current: null };
  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows while something is pending, but not for a moment', () => {
    const flag = createFlag();
    const { queryByTestId } = render(
      <MapLoadingIndicator iframeRef={iframeRef} pendingFlag={flag} />,
    );
    const shown = () => queryByTestId('map-loading-indicator') !== null;
    act(() => flag.set(true));
    wait(100);
    act(() => flag.set(false));
    wait(1000);
    expect(shown()).toBe(false);
    act(() => flag.set(true));
    wait(200);
    expect(shown()).toBe(true);
    // Stays on between two steps.
    act(() => flag.set(false));
    wait(100);
    act(() => flag.set(true));
    wait(1000);
    expect(shown()).toBe(true);
    act(() => flag.set(false));
    wait(300);
    expect(shown()).toBe(false);
  });

  it('shows for what the page is loading', () => {
    const { queryByTestId } = render(
      <MapLoadingIndicator iframeRef={iframeRef} pending />,
    );
    wait(200);
    expect(queryByTestId('map-loading-indicator')).not.toBeNull();
  });
});
