import 'dotenv/config'

export default {
  expo: {
    name: 'Peso Wise',
    slug: 'peso-wise',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    newArchEnabled: true,
    scheme: 'pesowise',
    splash: {
      image: './assets/splash-icon.png',
      resizeMode: 'contain',
      backgroundColor: '#141E1C',
    },
    ios: {
      supportsTablet: false,
      bundleIdentifier: 'com.pesowise.app',
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#4A7C6F',
      },
      edgeToEdgeEnabled: true,
      package: 'com.pesowise.app',
      googleServicesFile: './google-services.json',
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      [
        'expo-font',
        {
          fonts: [],
        },
      ],
    ],
    extra: {
      FIREBASE_API_KEY: process.env.FIREBASE_API_KEY,
      FIREBASE_AUTH_DOMAIN: process.env.FIREBASE_AUTH_DOMAIN,
      FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
      FIREBASE_STORAGE_BUCKET: process.env.FIREBASE_STORAGE_BUCKET,
      FIREBASE_MESSAGING_SENDER_ID: process.env.FIREBASE_MESSAGING_SENDER_ID,
      FIREBASE_APP_ID: process.env.FIREBASE_APP_ID,
      router: {
        origin: false,
      },
      eas: {
        projectId: process.env.EAS_PROJECT_ID ?? 'your-eas-project-id',
      },
    },
  },
}
