import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

export function getAuthRedirectUrl() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return window.location.origin;
  }

  return Linking.createURL('/', { scheme: 'litagora' });
}
