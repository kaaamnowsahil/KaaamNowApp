/**
 * @format
 */

import { getCrashlytics, setCrashlyticsCollectionEnabled } from '@react-native-firebase/crashlytics';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import { AppRegistry } from 'react-native';
import { App } from './src/App';
import { name as appName } from './app.json';

setCrashlyticsCollectionEnabled(getCrashlytics(), true);

// Notification pushes are shown by the OS; taps are handled in usePushNotifications.
setBackgroundMessageHandler(getMessaging(), async () => {});

AppRegistry.registerComponent(appName, () => App);
