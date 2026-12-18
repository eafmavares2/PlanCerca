import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { Pedometer } from 'expo-sensors';
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { CANAL_GENERAL } from './notificaciones';

export const openAppSettings = () => {
  Linking.openSettings().catch(() => {});
};

export const requestStartupPermissions = async () => {
  if (Platform.OS === 'web') {
    return {
      activity: 'unavailable',
      camera: 'unavailable',
      mediaLibrary: 'unavailable',
      notifications: 'unavailable',
    };
  }

  const results = {
    activity: 'undetermined',
    camera: 'undetermined',
    mediaLibrary: 'undetermined',
    notifications: 'undetermined',
  };

  try {
    if (
      Platform.OS === 'android' &&
      Number(Platform.Version) >= 29 &&
      PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION
    ) {
      const status = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION
      );
      results.activity =
        status === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : 'denied';
    } else {
      const pedPerm = await Pedometer.requestPermissionsAsync();
      results.activity = pedPerm?.granted ? 'granted' : pedPerm?.status || 'denied';
    }
  } catch {
    results.activity = 'unavailable';
  }

  try {
    const pedCheck = await Pedometer.getPermissionsAsync();
    if (!pedCheck?.granted && pedCheck?.canAskAgain !== false) {
      const pedReq = await Pedometer.requestPermissionsAsync();
      if (pedReq?.granted) results.activity = 'granted';
    }
  } catch {
  }

  try {
    const camCheck = await ImagePicker.getCameraPermissionsAsync();
    if (camCheck?.granted) {
      results.camera = 'granted';
    } else if (camCheck?.canAskAgain !== false) {
      const camReq = await ImagePicker.requestCameraPermissionsAsync();
      results.camera = camReq?.granted ? 'granted' : camReq?.status || 'denied';
    } else {
      results.camera = 'denied';
    }
  } catch {
    results.camera = 'unavailable';
  }

  try {
    const mediaCheck = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (mediaCheck?.granted) {
      results.mediaLibrary = 'granted';
    } else if (mediaCheck?.canAskAgain !== false) {
      const mediaReq = await ImagePicker.requestMediaLibraryPermissionsAsync();
      results.mediaLibrary = mediaReq?.granted
        ? 'granted'
        : mediaReq?.status || 'denied';
    } else {
      results.mediaLibrary = 'denied';
    }
  } catch {
    results.mediaLibrary = 'unavailable';
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CANAL_GENERAL, {
        name: 'Recordatorios FitYav',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const notifCheck = await Notifications.getPermissionsAsync();
    if (notifCheck?.granted) {
      results.notifications = 'granted';
    } else if (notifCheck?.canAskAgain !== false) {
      const notifReq = await Notifications.requestPermissionsAsync();
      results.notifications =
        notifReq?.granted ? 'granted' : notifReq?.status || 'denied';
    } else {
      results.notifications = 'denied';
    }
  } catch {
    results.notifications = 'unavailable';
  }

  return results;
};