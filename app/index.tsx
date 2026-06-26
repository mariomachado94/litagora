import { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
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

function getRecoverySessionParams(url: string) {
  const [, fragment = ''] = url.split('#');
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const params = new URLSearchParams(fragment || query);
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const type = params.get('type');

  if (type !== 'recovery' || !accessToken || !refreshToken) {
    return null;
  }

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
  };
}

export default function IndexScreen() {
  const [session, setSession] = useState<Session | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setIsLoadingSession(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setIsLoadingSession(false);
    });

    async function handleRecoveryUrl(url: string | null) {
      if (!url || !supabase) {
        return;
      }

      const recoverySessionParams = getRecoverySessionParams(url);
      if (!recoverySessionParams) {
        return;
      }

      setIsLoadingSession(true);
      const { data, error } = await supabase.auth.setSession(recoverySessionParams);
      setIsLoadingSession(false);

      if (error) {
        setIsPasswordRecovery(false);
        return;
      }

      setSession(data.session);
      setIsPasswordRecovery(Boolean(data.session));
    }

    Linking.getInitialURL().then(handleRecoveryUrl);

    const linkingSubscription = Linking.addEventListener('url', ({ url }) => {
      void handleRecoveryUrl(url);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
      }
    });

    return () => {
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
    return <SignedOutScreen />;
  }

  if (isPasswordRecovery) {
    return <PasswordRecoveryScreen />;
  }

  return <SignedInScreen session={session} />;
}
