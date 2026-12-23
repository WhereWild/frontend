// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { NavigationContext } from '@react-navigation/native';
import { usePathname } from 'expo-router';
import React from 'react';

const RETRY_MS = 50;
const MAX_RETRIES = 40;

const samePath = (a: string, b: string) => {
  try {
    return decodeURI(a) === decodeURI(b);
  } catch {
    return a === b;
  }
};

/** Whether the address bar shows `pathname`. The router renders a new screen
 * before it updates the address bar, so for a moment it still shows the
 * previous page. */
export const isAddressBarAt = (pathname: string) =>
  typeof window.location?.pathname !== 'string' ||
  samePath(window.location.pathname, pathname);

/** The address bar's query and fragment. On catch-all routes expo-router can
 * put the query after the fragment (`#section?variable=x`), where it isn't
 * part of `location.search`; this puts it back. */
export const readAddressBar = () => {
  const [, fragment, folded] =
    window.location.hash.match(/^#?([^?&]*)[?&]?(.*)$/) ?? [];
  const params = new URLSearchParams(window.location.search ?? '');
  new URLSearchParams(folded ?? '').forEach((value, key) => {
    if (!params.has(key)) {
      params.set(key, value);
    }
  });
  return { params, fragment: fragment ?? '' };
};

/** Returns a function that runs `callback` once the address bar shows this
 * screen, and never while another screen is on top. Screens below the top of
 * the stack stay mounted, and `usePathname` gives them the top screen's path,
 * so without this they would read and write another page's URL. Web only. */
export function useWhenAddressBarIsOurs() {
  const pathname = usePathname();
  const navigation = React.useContext(NavigationContext);

  return React.useCallback(
    (callback: () => void, delayMs = 0) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let retries = 0;
      const attempt = () => {
        if (navigation && !navigation.isFocused()) {
          return;
        }
        if (isAddressBarAt(pathname)) {
          callback();
        } else if (retries++ < MAX_RETRIES) {
          timer = setTimeout(attempt, RETRY_MS);
        }
      };
      if (delayMs > 0) {
        timer = setTimeout(attempt, delayMs);
      } else {
        attempt();
      }
      return () => clearTimeout(timer);
    },
    [navigation, pathname],
  );
}
