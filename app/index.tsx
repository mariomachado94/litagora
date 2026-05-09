import { Session } from '@supabase/supabase-js';
import { ReactNode, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { env } from '@/src/lib/env';
import { supabase } from '@/src/lib/supabase';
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

  return <SignedInScreen email={session.user.email ?? 'Signed-in reader'} />;
}

function ConfigurationRequired() {
  return (
    <Screen>
      <View style={styles.content}>
        <Text style={styles.kicker}>Bookie setup</Text>
        <Text style={styles.title}>Connect Supabase to continue.</Text>
        <Text style={styles.body}>
          Create a local .env file using .env.example, then add the Supabase project URL and
          publishable key.
        </Text>
      </View>
    </Screen>
  );
}

function SignedOutScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pendingAuthMode, setPendingAuthMode] = useState<'sign-in' | 'sign-up' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isSubmitting = pendingAuthMode !== null;

  async function submitAuth(mode: 'sign-in' | 'sign-up') {
    if (!supabase) {
      return;
    }

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setStatusMessage(null);
      setErrorMessage('Enter an email and password first.');
      return;
    }

    if (password.length < 6) {
      setStatusMessage(null);
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    setPendingAuthMode(mode);
    setStatusMessage(null);
    setErrorMessage(null);

    const result =
      mode === 'sign-in'
        ? await supabase.auth.signInWithPassword({ email: normalizedEmail, password })
        : await supabase.auth.signUp({ email: normalizedEmail, password });

    setPendingAuthMode(null);

    if (result.error) {
      setErrorMessage(result.error.message);
      return;
    }

    if (mode === 'sign-up' && !result.data.session) {
      setStatusMessage('Account created. Check your email to confirm the account, then sign in.');
      return;
    }

    setStatusMessage(mode === 'sign-in' ? 'Signed in.' : 'Account created and signed in.');
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.centeredContent}>
        <Text style={styles.brandTitle}>Bookie</Text>
        <Text style={styles.subtitle}>
          Connect with someone currently reading the same book as you
        </Text>
        <Text style={styles.body}>Sign in or create an account</Text>

        <View style={styles.form}>
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={(value) => {
              setEmail(value);
              setErrorMessage(null);
              setStatusMessage(null);
            }}
            placeholder="Email"
            placeholderTextColor={palette.mutedInk}
            style={styles.input}
            value={email}
          />
          <TextInput
            autoCapitalize="none"
            onChangeText={(value) => {
              setPassword(value);
              setErrorMessage(null);
              setStatusMessage(null);
            }}
            onSubmitEditing={() => submitAuth('sign-in')}
            placeholder="Password"
            placeholderTextColor={palette.mutedInk}
            returnKeyType="done"
            secureTextEntry
            style={styles.input}
            value={password}
          />
        </View>

        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
        {statusMessage ? <Text style={styles.successText}>{statusMessage}</Text> : null}

        <View style={styles.actions}>
          <Pressable
            disabled={isSubmitting}
            onPress={() => submitAuth('sign-in')}
            style={[styles.button, isSubmitting && styles.disabled]}>
            <View style={styles.buttonContent}>
              {pendingAuthMode === 'sign-in' ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : null}
              <Text style={styles.buttonText}>Sign in</Text>
            </View>
          </Pressable>
          <Pressable
            disabled={isSubmitting}
            onPress={() => submitAuth('sign-up')}
            style={[styles.secondaryButton, isSubmitting && styles.disabled]}>
            <View style={styles.buttonContent}>
              {pendingAuthMode === 'sign-up' ? (
                <ActivityIndicator color={palette.accentDark} size="small" />
              ) : null}
              <Text style={styles.secondaryButtonText}>Create account</Text>
            </View>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function SignedInScreen({ email }: { email: string }) {
  async function signOut() {
    await supabase?.auth.signOut();
  }

  return (
    <Screen>
      <View style={styles.content}>
        <Text style={styles.kicker}>Signed in</Text>
        <Text style={styles.title}>Foundation is ready.</Text>
        <Text style={styles.body}>
          {email} is authenticated. Next we can add profile setup, active book selection, and seeded
          discovery.
        </Text>
        <Pressable onPress={signOut} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Sign out</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.container}>{children}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: palette.paper,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  content: {
    gap: 18,
  },
  centeredContent: {
    alignItems: 'stretch',
    gap: 18,
  },
  centered: {
    alignItems: 'center',
    gap: 12,
  },
  kicker: {
    color: palette.accent,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0,
    textTransform: 'uppercase',
  },
  title: {
    color: palette.ink,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 0,
    lineHeight: 38,
  },
  brandTitle: {
    color: palette.accent,
    fontSize: 52,
    fontWeight: '900',
    letterSpacing: 0,
    lineHeight: 58,
    textAlign: 'center',
  },
  subtitle: {
    color: palette.ink,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: 29,
    textAlign: 'center',
  },
  body: {
    color: palette.mutedInk,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  mutedText: {
    color: palette.mutedInk,
    fontSize: 15,
  },
  errorText: {
    color: '#9b2c2c',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  successText: {
    color: palette.accentDark,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  form: {
    gap: 12,
    marginTop: 8,
  },
  input: {
    backgroundColor: palette.panel,
    borderColor: palette.line,
    borderRadius: 8,
    borderWidth: 1,
    color: palette.ink,
    fontSize: 16,
    minHeight: 52,
    paddingHorizontal: 14,
  },
  actions: {
    gap: 12,
    marginTop: 2,
  },
  button: {
    alignItems: 'center',
    backgroundColor: palette.accent,
    borderRadius: 8,
    minHeight: 52,
    justifyContent: 'center',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  buttonContent: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: palette.panel,
    borderColor: palette.line,
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: palette.accentDark,
    fontSize: 16,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
});
