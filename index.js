/**
 * @format
 */

import 'react-native-get-random-values';
import { AppRegistry } from 'react-native';
import { App } from './src/App';
import { name as appName } from './app.json';

try {
  const { getCrashlytics, setCrashlyticsCollectionEnabled } = require('@react-native-firebase/crashlytics');
  setCrashlyticsCollectionEnabled(getCrashlytics(), true);
} catch (error) {
  console.warn('Crashlytics is not in this build.', error);
}

try {
  const { getMessaging, setBackgroundMessageHandler } = require('@react-native-firebase/messaging');
  // Notification pushes are shown by the OS; taps are handled in usePushNotifications.
  setBackgroundMessageHandler(getMessaging(), async () => {});
} catch (error) {
  console.warn('Push messaging is not in this build.', error);
}

AppRegistry.registerComponent(appName, () => App);
