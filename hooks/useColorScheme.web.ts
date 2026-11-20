import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { useColorScheme as useRNColorScheme } from 'react-native';
import { useOptionalSettings } from '@/context/SettingsContext';

const DEFAULT_COLOR_SCHEME: 'light' | 'dark' = 'dark';

/** Pages that always render in the light theme, whatever the user's setting or
 * system preference (the visualization study, so every participant sees the
 * same basemap and contrast). */
const FORCED_LIGHT_PATHS = ['/study'];

/**
 * To support static rendering, this value needs to be re-calculated on the client side for web
 */
export function useColorScheme() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const settings = useOptionalSettings();
  const pathname = usePathname();

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  const colorScheme = useRNColorScheme();

  if (FORCED_LIGHT_PATHS.includes(pathname)) {
    return 'light';
  }

  if (settings?.colorModeOverride === 'light') {
    return 'light';
  }

  if (settings?.colorModeOverride === 'dark') {
    return 'dark';
  }

  if (hasHydrated) {
    return colorScheme ?? DEFAULT_COLOR_SCHEME;
  }

  return DEFAULT_COLOR_SCHEME;
}
