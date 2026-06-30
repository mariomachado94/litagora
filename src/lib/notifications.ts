import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from '@/src/lib/supabase';

const PUSH_INSTALL_ID_KEY = 'litagora.pushInstallId';

if (Platform.OS !== 'web' && Constants.appOwnership !== 'expo') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: false,
      shouldShowList: false,
    }),
  });
}

export function canUsePushNotificationsRuntime() {
  return Platform.OS !== 'web' && Constants.appOwnership !== 'expo' && Device.isDevice;
}

function createInstallId() {
  const randomValue =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return `install-${randomValue}`;
}

async function getInstallId() {
  const existingInstallId = await AsyncStorage.getItem(PUSH_INSTALL_ID_KEY);

  if (existingInstallId) {
    return existingInstallId;
  }

  const nextInstallId = createInstallId();
  await AsyncStorage.setItem(PUSH_INSTALL_ID_KEY, nextInstallId);
  return nextInstallId;
}

function getExpoProjectId() {
  return (
    Constants.easConfig?.projectId ??
    (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ??
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID
  );
}

export async function registerPushTokenForUser(userId: string) {
  try {
    if (!supabase || !canUsePushNotificationsRuntime()) {
      return;
    }

    const projectId = getExpoProjectId();

    if (!projectId) {
      console.warn('Skipping push registration because no EAS project id is configured.');
      return;
    }

    const existingPermissions = await Notifications.getPermissionsAsync();
    const finalPermissions =
      existingPermissions.status === 'granted'
        ? existingPermissions
        : await Notifications.requestPermissionsAsync({
            ios: {
              allowAlert: true,
              allowBadge: true,
              allowSound: true,
            },
          });

    if (finalPermissions.status !== 'granted') {
      return;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#9C642F',
      });
    }

    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    const installId = await getInstallId();

    const { error } = await supabase.rpc('upsert_push_token', {
      p_device_id: installId,
      p_expo_push_token: token.data,
      p_platform: Platform.OS,
    });

    if (error) {
      console.warn('Failed to register push token.', error.message);
      return;
    }

    console.log('Registered push token for this device.', {
      platform: Platform.OS,
      tokenPrefix: token.data.slice(0, 24),
    });
  } catch (error) {
    console.warn('Failed to register push token.', error);
  }
}

export async function setAppIconBadgeCount(count: number) {
  if (!canUsePushNotificationsRuntime()) {
    return;
  }

  try {
    await Notifications.setBadgeCountAsync(Math.max(0, count));
  } catch (error) {
    console.warn('Failed to update app icon badge count.', error);
  }
}

export async function deactivateCurrentDevicePushToken(userId: string) {
  if (!supabase || Platform.OS === 'web' || Constants.appOwnership === 'expo') {
    return;
  }

  const installId = await AsyncStorage.getItem(PUSH_INSTALL_ID_KEY);

  if (!installId) {
    return;
  }

  const { error } = await supabase
    .from('push_tokens')
    .update({
      is_active: false,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('device_id', installId);

  if (error) {
    console.warn('Failed to deactivate push token.', error.message);
  }

  await setAppIconBadgeCount(0);
}
