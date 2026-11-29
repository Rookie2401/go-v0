import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: process.env.GOREVIEW_BUNDLE_ID || 'com.example.provisional.goreview',
  appName: 'GoReview',
  webDir: 'web',
  // GoReview already owns the notch and home-indicator spacing with
  // viewport-fit=cover and env(safe-area-inset-*). Native automatic insets
  // would apply that spacing twice and expose the WKWebView background as
  // bands above and below the page.
  ios: { contentInset: 'never', backgroundColor: '#211a15', zoomEnabled: true },
  // Intentionally no server.url: release builds load the bundled app files.
};

export default config;
