import { Session } from '@supabase/supabase-js';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Screen } from '@/src/components/Screen';
import {
  deactivateCurrentDevicePushToken,
  registerPushTokenForUser,
} from '@/src/lib/notifications';
import { supabase } from '@/src/lib/supabase';
import { ActiveBookSelectionScreen } from '@/src/screens/app-flow/ActiveBookSelectionScreen';
import { MainAppScreen } from '@/src/screens/app-flow/MainAppScreen';
import { ProfileSetupScreen } from '@/src/screens/app-flow/ProfileSetupScreen';
import { TopBooksSetupScreen } from '@/src/screens/app-flow/TopBooksScreen';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ActiveBookProfile, Profile } from '@/src/types/domain';

export function ConfigurationRequired() {
  return (
    <Screen>
      <View style={styles.content}>
        <Text style={styles.kicker}>Litagora setup</Text>
        <Text style={styles.title}>Connect Supabase to continue.</Text>
        <Text style={styles.body}>
          Create a local .env file using .env.example, then add the Supabase project URL and
          publishable key.
        </Text>
      </View>
    </Screen>
  );
}

export function SignedOutScreen() {
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pendingAuthMode, setPendingAuthMode] = useState<'sign-in' | 'sign-up' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const passwordInputRef = useRef<TextInput>(null);
  const isSubmitting = pendingAuthMode !== null;
  const isSignUp = authMode === 'sign-up';

  function switchAuthMode(nextAuthMode: 'sign-in' | 'sign-up') {
    setAuthMode(nextAuthMode);
    setStatusMessage(null);
    setErrorMessage(null);
  }

  async function submitAuth(mode: 'sign-in' | 'sign-up') {
    if (!supabase || isSubmitting) {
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
      setAuthMode('sign-in');
      setStatusMessage('Account created. Check your email to confirm the account, then sign in.');
      return;
    }

    setStatusMessage(mode === 'sign-in' ? 'Signed in.' : 'Account created and signed in.');
  }

  return (
    <Screen style={styles.authScreenContainer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.authKeyboardAvoidingView}>
        <ScrollView
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentContainerStyle={styles.authScrollContent}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled">
          <Text style={styles.brandTitle}>Litagora</Text>
          <Text style={styles.subtitle}>Read together</Text>
          <Text style={styles.body}>
            {isSignUp ? 'Create an account to find readers.' : 'Sign in to keep reading together.'}
          </Text>

          <View style={styles.form}>
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              blurOnSubmit={false}
              keyboardType="email-address"
              onChangeText={(value) => {
                setEmail(value);
                setErrorMessage(null);
                setStatusMessage(null);
              }}
              onSubmitEditing={() => passwordInputRef.current?.focus()}
              placeholder="Email"
              placeholderTextColor={palette.mutedInk}
              returnKeyType="next"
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
              onSubmitEditing={() => submitAuth(authMode)}
              placeholder="Password"
              placeholderTextColor={palette.mutedInk}
              ref={passwordInputRef}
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
              onPress={() => submitAuth(authMode)}
              style={[styles.button, isSubmitting && styles.disabled]}>
              <View style={styles.buttonContent}>
                {pendingAuthMode === authMode ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : null}
                <Text style={styles.buttonText}>{isSignUp ? 'Create account' : 'Sign in'}</Text>
              </View>
            </Pressable>
            <Pressable
              disabled={isSubmitting}
              onPress={() => switchAuthMode(isSignUp ? 'sign-in' : 'sign-up')}
              style={[styles.secondaryButton, isSubmitting && styles.disabled]}>
              <Text style={styles.secondaryButtonText}>
                {isSignUp ? 'I already have an account' : 'Create account'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

export function SignedInScreen({ session }: { session: Session }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [activeBookProfile, setActiveBookProfile] = useState<ActiveBookProfile | null>(null);
  const [shouldShowTopBooksOnboarding, setShouldShowTopBooksOnboarding] = useState(false);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadProfile() {
      if (!supabase) {
        return;
      }

      setIsLoadingProfile(true);
      setProfileError(null);

      const { data: profileData, error: profileLoadError } = await supabase
        .from('profiles')
        .select(
          'id, display_name, age, bio, photo_url, location_label, location_enabled, latitude, longitude, radius_km',
        )
        .eq('id', session.user.id)
        .maybeSingle();

      if (!isMounted) {
        return;
      }

      if (profileLoadError) {
        setProfileError(profileLoadError.message);
        setIsLoadingProfile(false);
        return;
      }

      setProfile(profileData);

      if (!profileData) {
        setActiveBookProfile(null);
        setIsLoadingProfile(false);
        return;
      }

      const { data: activeBookData, error: activeBookError } = await supabase
        .from('user_book_profiles')
        .select(
          `
          active_book_id,
          active_book_status,
          active_book_note,
          books:active_book_id (
            id,
            external_source,
            external_id,
            title,
            author,
            cover_url
          )
        `,
        )
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (!isMounted) {
        return;
      }

      if (activeBookError) {
        setProfileError(activeBookError.message);
      } else {
        setActiveBookProfile(activeBookData as ActiveBookProfile | null);
      }

      setIsLoadingProfile(false);
    }

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, [session.user.id]);

  async function completeSignOut() {
    await deactivateCurrentDevicePushToken(session.user.id);
    await supabase?.auth.signOut();
  }

  function signOut() {
    Alert.alert('Sign out?', 'You can sign back in anytime.', [
      {
        text: 'Cancel',
        style: 'cancel',
      },
      {
        text: 'Sign out',
        onPress: () => {
          void completeSignOut();
        },
        style: 'destructive',
      },
    ]);
  }

  useEffect(() => {
    if (!profile) {
      return;
    }

    void registerPushTokenForUser(session.user.id);
  }, [profile, session.user.id]);

  if (isLoadingProfile) {
    return (
      <Screen>
        <View style={styles.centered}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading profile</Text>
        </View>
      </Screen>
    );
  }

  if (profileError) {
    return (
      <Screen>
        <View style={styles.content}>
          <Text style={styles.kicker}>Profile setup</Text>
          <Text style={styles.title}>Could not load your profile.</Text>
          <Text style={styles.errorText}>{profileError}</Text>
          <Pressable onPress={signOut} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Sign out</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  if (!profile) {
    return (
      <ProfileSetupScreen
        email={session.user.email ?? 'Signed-in reader'}
        userId={session.user.id}
        onProfileSaved={(nextProfile) => {
          setProfile(nextProfile);
          setActiveBookProfile(null);
        }}
        onSignOut={signOut}
      />
    );
  }

  if (!activeBookProfile?.books) {
    return (
      <ActiveBookSelectionScreen
        displayName={profile.display_name}
        userId={session.user.id}
        onActiveBookSelected={(nextActiveBookProfile) => {
          setActiveBookProfile(nextActiveBookProfile);
          setShouldShowTopBooksOnboarding(true);
        }}
        onSignOut={signOut}
      />
    );
  }

  if (shouldShowTopBooksOnboarding) {
    return (
      <Screen style={styles.onboardingFlowContainer}>
        <TopBooksSetupScreen
          userId={session.user.id}
          onDone={() => setShouldShowTopBooksOnboarding(false)}
          onSignOut={signOut}
        />
      </Screen>
    );
  }

  return (
    <MainAppScreen
      activeBookProfile={{ ...activeBookProfile, books: activeBookProfile.books }}
      profile={profile}
      userId={session.user.id}
      onActiveBookChanged={(nextActiveBookProfile) => {
        setActiveBookProfile(nextActiveBookProfile);
      }}
      onSignOut={signOut}
    />
  );
}
