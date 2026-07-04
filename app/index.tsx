import AsyncStorage from '@react-native-async-storage/async-storage';
import { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
import { PASSWORD_RECOVERY_STORAGE_KEY } from '@/src/lib/authRecovery';
import { env } from '@/src/lib/env';
import { supabase } from '@/src/lib/supabase';
import {
  ConfigurationRequired,
  PasswordRecoveryScreen,
  SignedInScreen,
  SignedOutScreen,
} from '@/src/screens/AppFlow';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';

function getAuthSessionParams(url: string) {
  const [, fragment = ''] = url.split('#');
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const params = new URLSearchParams(fragment || query);
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const type = params.get('type');

  if (!accessToken || !refreshToken) {
    return null;
  }

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    type,
  };
}

export default function IndexScreen() {
  const [session, setSession] = useState<Session | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [authLinkError, setAuthLinkError] = useState<string | null>(null);

  useEffect(() => {
    let isDisposed = false;

    if (!supabase) {
      setIsLoadingSession(false);
      return;
    }

    const authClient = supabase;

    async function applyAuthUrl(url: string | null) {
      if (!url) {
        return false;
      }

      const authSessionParams = getAuthSessionParams(url);
      if (!authSessionParams) {
        return false;
      }

      let result;
      try {
        result = await authClient.auth.setSession({
          access_token: authSessionParams.access_token,
          refresh_token: authSessionParams.refresh_token,
        });
      } catch {
        if (isDisposed) {
          return true;
        }

        setIsPasswordRecovery(false);
        setAuthLinkError('Could not open that auth link. Check your connection and try again.');
        return true;
      }

      if (isDisposed) {
        return true;
      }

      const { data, error } = result;

      if (error) {
        setIsPasswordRecovery(false);
        setAuthLinkError(error.message);
        return true;
      }

      setSession(data.session);
      const isRecoveryLink = authSessionParams.type === 'recovery' && Boolean(data.session);
      if (isRecoveryLink) {
        await AsyncStorage.setItem(PASSWORD_RECOVERY_STORAGE_KEY, 'true');
      } else {
        await AsyncStorage.removeItem(PASSWORD_RECOVERY_STORAGE_KEY);
      }

      if (isDisposed) {
        return true;
      }

      setIsPasswordRecovery(isRecoveryLink);
      return true;
    }

    async function loadInitialSession() {
      try {
        const initialUrl = await Linking.getInitialURL();
        const handledAuthUrl = await applyAuthUrl(initialUrl);
        if (handledAuthUrl || isDisposed) {
          return;
        }

        const { data } = await authClient.auth.getSession();
        if (isDisposed) {
          return;
        }

        setSession(data.session);
        const recoveryInProgress = await AsyncStorage.getItem(PASSWORD_RECOVERY_STORAGE_KEY);
        if (!isDisposed) {
          setIsPasswordRecovery(Boolean(data.session && recoveryInProgress === 'true'));
        }
      } catch {
        if (!isDisposed) {
          setAuthLinkError('Could not check your session. Check your connection and try again.');
        }
      } finally {
        if (!isDisposed) {
          setIsLoadingSession(false);
        }
      }
    }

    void loadInitialSession();

    const linkingSubscription = Linking.addEventListener('url', ({ url }) => {
      setIsLoadingSession(true);
      setAuthLinkError(null);
      void applyAuthUrl(url).finally(() => {
        if (!isDisposed) {
          setIsLoadingSession(false);
        }
      });
    });

    const {
      data: { subscription },
    } = authClient.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'SIGNED_OUT') {
        void AsyncStorage.removeItem(PASSWORD_RECOVERY_STORAGE_KEY);
        setIsPasswordRecovery(false);
        setAuthLinkError(null);
      }
    });

    return () => {
      isDisposed = true;
      linkingSubscription.remove();
      subscription.unsubscribe();
    };
  }, []);

  if (!env.isSupabaseConfigured) {
    return <ConfigurationRequired />;
  }

  if (isLoadingSession) {
    return (
      <Screen>
        <View style={styles.centered}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Checking session</Text>
        </View>
      </Screen>
    );
  }

  if (!session) {
    return <SignedOutScreen initialErrorMessage={authLinkError} />;
  }

  if (isPasswordRecovery) {
    return <PasswordRecoveryScreen email={session.user.email ?? null} />;
  }

  return <SignedInScreen session={session} />;
}
