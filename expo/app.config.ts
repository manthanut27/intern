import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Health Cashless Pre-Auth',
  slug: 'health-preauth-mobile',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'healthpreauth',
  userInterfaceStyle: 'light',
  android: {
    package: 'com.healthpreauth.app',
    adaptiveIcon: {
      backgroundColor: '#059669',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-sqlite',
  ],
  experiments: {
    typedRoutes: true,
  },
});
