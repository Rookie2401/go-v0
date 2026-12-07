import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: process.env.BIBLIA_BUNDLE_ID || 'com.example.provisional.biblia',
  appName: 'Biblia',
  webDir: 'web',
  // Biblia uses viewport-fit=cover and CSS env(safe-area-inset-*) for its own
  // edge spacing; UIKit must not apply a second automatic inset to the WebView.
  ios: { contentInset: 'never', zoomEnabled: true },
  // Intentionally no server.url: release builds load the bundled app files.
};

export default config;
