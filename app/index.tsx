import { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
import { env } from '@/src/lib/env';
import { supabase } from '@/src/lib/supabase';
import { ConfigurationRequired, SignedInScreen, SignedOutScreen } from '@/src/screens/AppFlow';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';

export default function IndexScreen() {
  const [session, setSession] = useState<Session | null>(null);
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

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => subscription.unsubscribe();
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

  return <SignedInScreen session={session} />;
}
