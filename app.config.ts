import type { ExpoConfig } from 'expo/config';
import identity from './identity.json';
import { isSafeApiAddress } from './src/lib/apiAddress.ts';

// Without this check a release would aim at localhost. `expo export` reads this file before it sets NODE_ENV.
const release = process.env.NODE_ENV === 'production' || process.argv.some((argument) => /^export(:|$)/.test(argument));
// For the end-to-end checks only: a build that talks to a server of this machine, never to publish.
const localBuild = process.env.EXPO_PUBLIC_LOCAL_BUILD === '1';
// The public web image gets its address when it starts. A phone app cannot: it needs one now.
const platforms = process.argv.filter((_, i) => ['--platform', '-p'].includes(process.argv[i - 1]));
const runtimeApi = process.env.EXPO_PUBLIC_RUNTIME_API === '1' && platforms.length > 0 && platforms.every((platform) => platform === 'web');
// Metro reads this file again in its workers, which do not know the command: what the command was allowed is handed down to them.
const CHECKED = 'TRAJEO_API_ADDRESS_CHECKED';
if (release && process.env[CHECKED] !== '1' && !runtimeApi && !isSafeApiAddress(process.env.EXPO_PUBLIC_API_URL ?? '', localBuild)) {
  throw new Error('EXPO_PUBLIC_API_URL is missing or not https: set it to the address of the API, for example https://api.example.org, then build again.');
}
if (release) process.env[CHECKED] = '1';

/** The name and the store identifiers come from identity.json. */
const config: ExpoConfig = {
  name: identity.name,
  slug: identity.slug,
  version: '0.1.0',
  orientation: 'default',
  scheme: identity.slug,
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#F3F5F6',
  // What iOS says when it asks for a permission. French is in the plugins below.
  locales: {
    nl: {
      ios: {
        NSLocationWhenInUseUsageDescription: `${identity.name} gebruikt uw locatie om haltes en voertuigen in de buurt te tonen, en om een melding te controleren op het moment dat u ze verstuurt.`,
        NSCameraUsageDescription: `${identity.name} gebruikt de camera om een foto van een voertuig toe te voegen.`,
        NSPhotoLibraryUsageDescription: `${identity.name} opent de foto van een voertuig die u kiest.`
      }
    },
    en: {
      ios: {
        NSLocationWhenInUseUsageDescription: `${identity.name} uses your location to show nearby stops and vehicles, and to check a report when you send it.`,
        NSCameraUsageDescription: `${identity.name} uses the camera to add a photo of a vehicle.`,
        NSPhotoLibraryUsageDescription: `${identity.name} opens the vehicle photo that you choose.`
      }
    }
  },
  ios: {
    bundleIdentifier: identity.iosBundleIdentifier,
    supportsTablet: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      CFBundleDevelopmentRegion: 'fr',
      // Encrypted traffic only; the local network stays open for development builds.
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true }
    }
  },
  android: {
    package: identity.androidPackage,
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: './assets/icon-foreground.png',
      backgroundImage: './assets/icon-background.png',
      monochromeImage: './assets/icon-monochrome.png',
      backgroundColor: '#D3E5F6'
    },
    blockedPermissions: [
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE'
    ]
  },
  web: {
    output: 'single',
    bundler: 'metro',
    favicon: './assets/favicon.png',
    lang: 'fr'
  },
  plugins: [
    // No list of routes in the shipped app.
    ['expo-router', { sitemap: false }],
    '@maplibre/maplibre-react-native',
    'expo-font',
    'expo-image',
    'expo-sharing',
    'expo-status-bar',
    [
      'expo-secure-store',
      {
        faceIDPermission: false,
        configureAndroidBackup: false
      }
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#F3F5F6',
        image: './assets/splash.png',
        imageWidth: 180,
        dark: {
          backgroundColor: '#111618',
          image: './assets/splash-dark.png'
        }
      }
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission: `${identity.name} utilise votre position pour montrer les arrêts et les véhicules proches, et pour vérifier un signalement au moment où vous l'envoyez.`,
        locationAlwaysPermission: false,
        locationAlwaysAndWhenInUsePermission: false,
        motionUsagePermission: false,
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false
      }
    ],
    [
      'expo-image-picker',
      {
        cameraPermission: `${identity.name} utilise l'appareil photo pour ajouter une photo de véhicule.`,
        photosPermission: `${identity.name} ouvre la photo de véhicule que vous choisissez.`,
        microphonePermission: false
      }
    ],
    [
      'expo-notifications',
      {
        icon: './assets/notification.png',
        color: '#2A4490'
      }
    ]
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true
  }
};

export default config;
