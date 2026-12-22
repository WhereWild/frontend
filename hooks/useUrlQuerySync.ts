// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import React from 'react';
import { Platform } from 'react-native';
import { readAddressBar, useWhenAddressBarIsOurs } from './useAddressBar';

/** Mirrors `values` into this page's query string (null or empty removes the
 * key, undefined leaves it alone, e.g. while still loading), so copying the address bar reproduces the view. One-directional, and
 * replaces the history entry rather than adding one. */
export function useUrlQuerySync(
  values: Record<string, string | null | undefined>,
  delayMs = 1,
) {
  const whenOurs = useWhenAddressBarIsOurs();
  const serialized = JSON.stringify(
    Object.entries(values)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, value || null]),
  );

  React.useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    return whenOurs(() => {
      const { params, fragment } = readAddressBar();
      for (const [key, value] of JSON.parse(serialized)) {
        if (value) {
          params.set(key, value);
        } else {
          params.delete(key);
        }
      }
      const query = params.toString();
      const { pathname, search, hash } = window.location;
      const nextUrl = `${pathname}${query ? `?${query}` : ''}${fragment ? `#${fragment}` : ''}`;
      if (nextUrl !== `${pathname}${search}${hash}`) {
        // The router keeps its history id in history.state: dropping it
        // makes back and forward land on the wrong page.
        window.history.replaceState(window.history.state, '', nextUrl);
      }
    }, delayMs);
  }, [delayMs, serialized, whenOurs]);
}
