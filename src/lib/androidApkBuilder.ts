import PizZip from 'pizzip';
import { InstitutionalSettings } from '../types';

export function getAppShareBaseUrl(): string {
  if (typeof window === 'undefined') return 'https://localhost:3000/';
  return `${window.location.origin}${window.location.pathname}`;
}

export function getPwaBuilderUrl(appUrl?: string): string {
  const target = encodeURIComponent(appUrl || getAppShareBaseUrl());
  return `https://www.pwabuilder.com/?url=${target}`;
}

export function downloadAndroidApkProjectKit(settings?: InstitutionalSettings | null): void {
  const appOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://localhost:3000';
  const appName = settings?.shortName?.trim() || 'GBELS AGSPM';
  const fullName = settings?.schoolName?.trim() || 'GBELS Abdul Ghafoor Samejo Paro Mehlani';

  const zip = new PizZip();

  const capacitorConfig = {
    appId: 'pk.edu.sindh.gbelsagspm',
    appName,
    webDir: 'dist',
    server: {
      url: appOrigin,
      cleartext: appOrigin.startsWith('http://'),
      androidScheme: 'https'
    },
    android: {
      allowMixedContent: false,
      captureInput: true,
      webContentsDebuggingEnabled: false
    }
  };

  const packageJson = {
    name: 'gbels-agspm-android-apk',
    version: '1.0.0',
    private: true,
    description: `${fullName} Android APK Wrapper Project`,
    scripts: {
      'init:android': 'npx cap add android',
      'sync:android': 'npx cap sync android',
      'open:android': 'npx cap open android',
      'twa:init': 'npx @bubblewrap/cli init --manifest twa-manifest.json',
      'twa:build': 'npx @bubblewrap/cli build'
    },
    dependencies: {
      '@capacitor/android': '^7.0.0',
      '@capacitor/core': '^7.0.0'
    },
    devDependencies: {
      '@capacitor/cli': '^7.0.0'
    }
  };

  const twaManifest = {
    packageId: 'pk.edu.sindh.gbelsagspm',
    host: appOrigin.replace(/^https?:\/\//, '').split('/')[0],
    name: fullName,
    launcherName: appName.slice(0, 12),
    display: 'standalone',
    themeColor: '#1E3A8A',
    navigationColor: '#0F172A',
    backgroundColor: '#FFFFFF',
    enableNotifications: true,
    startUrl: '/',
    iconUrl: `${appOrigin}/pwa-512x512.png`,
    maskableIconUrl: `${appOrigin}/pwa-maskable-512x512.png`,
    splashScreenFadeOutDuration: 300,
    signingKey: {
      path: './android.keystore',
      alias: 'gbelsagspm'
    },
    appVersionName: '1.0.0',
    appVersionCode: 1,
    shortcuts: [],
    generatorApp: 'gbels-agspm-kit',
    fallbackType: 'customtabs',
    features: {
      locationDelegation: {
        enabled: true
      }
    }
  };

  const androidManifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="${appName}"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/AppTheme">
        <activity
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation"
            android:name=".MainActivity"
            android:label="${appName}"
            android:theme="@style/AppTheme.NoActionBarLaunch"
            android:launchMode="singleTask"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;

  const instructions = `${fullName} — Android APK Build Guide
====================================================================

App URL: ${appOrigin}
Package ID: pk.edu.sindh.gbelsagspm

OPTION A — Instant Online APK (No Coding / No Android Studio Needed)
--------------------------------------------------------------------
1. Make sure your app is Published/Live at an HTTPS URL (not localhost).
2. Open: https://www.pwabuilder.com/
3. Paste your live App URL and click "Start".
4. Click "Package for stores" -> choose "Android" -> click "Download Package".
5. Unzip the downloaded file and install app-release-signed.apk on any Android phone.

OPTION B — Build Signed APK Locally via Capacitor + Android Studio
--------------------------------------------------------------------
Requirements: Node.js 18+ and Android Studio (Android SDK + JDK 17).
1. Extract this ZIP into a folder and create an empty "dist/index.html" placeholder (or copy your built "dist" folder for 100% bundled offline assets).
2. Run:
   npm install
   npx cap add android
3. Replace android/app/src/main/AndroidManifest.xml with android-template/AndroidManifest.xml so GPS Location, Camera, and Notifications permissions are included.
4. Run:
   npx cap sync android
   npx cap open android
5. In Android Studio: Build -> Build Bundle(s) / APK(s) -> Build APK(s).

OPTION C — Instant WebAPK Right on Android Phone (No APK File Needed)
--------------------------------------------------------------------
1. Open ${appOrigin} in Google Chrome on Android.
2. Tap "Install App" inside the header OR Chrome menu (3 dots) -> "Install app".
3. Android installs it directly as a full-screen offline mobile app with icon, offline GPS geofence, and voice alerts.
`;

  zip.file('capacitor.config.json', JSON.stringify(capacitorConfig, null, 2));
  zip.file('package.json', JSON.stringify(packageJson, null, 2));
  zip.file('twa-manifest.json', JSON.stringify(twaManifest, null, 2));
  zip.file('android-template/AndroidManifest.xml', androidManifestXml);
  zip.file('BUILD_APK_INSTRUCTIONS.txt', instructions);

  const blob = zip.generate({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'GBELS_AGSPM_Android_APK_Kit.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
