import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.sepur.simulator',
  appName: 'Indonesia Railway Manager',
  webDir: 'dist',
  backgroundColor: '#005a9c',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#005a9c',
      showSpinner: false,
      androidScaleType: 'CENTER_INSIDE',
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#005a9c',
      overlaysWebView: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_sepur',
      iconColor: '#005A9C',
    },
  },
};

export default config;
