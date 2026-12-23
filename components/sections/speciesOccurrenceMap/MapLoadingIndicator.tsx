// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Colors, Size } from '@/constants/theme';
import { useColorScheme } from '@/hooks/useColorScheme';
import { createFlag, type Flag } from '@/utils/flag';
import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

export const MAP_LOADING_MESSAGE_TYPE = 'mapLoading';

/** Skips what is done in a moment, and bridges the gap between steps. */
const SHOW_AFTER_MS = 150;
const HIDE_AFTER_MS = 250;

const NEVER = createFlag();

type MapLoadingIndicatorProps = {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  /** Something the page is loading for the map. */
  pending?: boolean;
  /** The same, for what changes while the map moves. */
  pendingFlag?: Flag;
  /** The flat map has its zoom buttons in this corner. */
  besideZoomButtons?: boolean;
};

/** A spinner in the top left corner while anything on the map is still on its way.
 * Keeps its own state, so showing it never redraws the map or the page. */
export function MapLoadingIndicator({
  iframeRef,
  pending = false,
  pendingFlag = NEVER,
  besideZoomButtons = false,
}: MapLoadingIndicatorProps) {
  const palette = Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const flagged = React.useSyncExternalStore(
    pendingFlag.subscribe,
    pendingFlag.get,
    pendingFlag.get,
  );

  const [tilesLoading, setTilesLoading] = React.useState(false);
  React.useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onMessage = ({ source, data }: MessageEvent) => {
      if (
        data?.type === MAP_LOADING_MESSAGE_TYPE &&
        source === iframeRef.current?.contentWindow
      ) {
        setTilesLoading(Boolean(data.loading));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [iframeRef]);

  const busy = pending || flagged || tilesLoading;
  const [visible, setVisible] = React.useState(false);
  React.useEffect(() => {
    const timer = setTimeout(
      () => setVisible(busy),
      busy ? SHOW_AFTER_MS : HIDE_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [busy]);

  if (!visible) return null;
  return (
    <View
      testID='map-loading-indicator'
      pointerEvents='none'
      accessibilityLabel='Loading map data'
      style={[
        styles.container,
        besideZoomButtons && styles.besideZoomButtons,
        { backgroundColor: palette.background.default.secondary },
      ]}
    >
      <ActivityIndicator size='small' color={palette.icon.brand.default} />
    </View>
  );
}

const styles = StyleSheet.create({
  // In the corner, in the space the legend leaves above it.
  container: {
    position: 'absolute',
    left: 8,
    top: 8,
    width: 40,
    height: 40,
    zIndex: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Size.radius['400'],
  },
  besideZoomButtons: {
    left: 54,
    top: 10,
  },
});
