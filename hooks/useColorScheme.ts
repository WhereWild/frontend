import { usePathname } from 'expo-router';
import { useColorScheme as useRNColorScheme } from 'react-native';
import { useOptionalSettings } from '@/context/SettingsContext';

const DEFAULT_COLOR_SCHEME = 'dark';

/** Pages that always render in the light theme, whatever the user's setting or
 * system preference (the visualization study, so every participant sees the
 * same basemap and contrast). */
const FORCED_LIGHT_PATHS = ['/study'];

/**
 * Returns the current color scheme ('light' or 'dark').
 * Defaults to 'dark' if the system color scheme is null or undefined so the UI loads in dark mode.
 */
export function useColorScheme() {
  const settings = useOptionalSettings();
  const colorScheme = useRNColorScheme();
  const pathname = usePathname();

  if (FORCED_LIGHT_PATHS.includes(pathname)) {
    return 'light';
  }

  if (settings?.colorModeOverride === 'light') {
    return 'light';
  }

  if (settings?.colorModeOverride === 'dark') {
    return 'dark';
  }

  return colorScheme ?? DEFAULT_COLOR_SCHEME;
}
