import AsyncStorage from '@react-native-async-storage/async-storage';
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
import { getAuthRedirectUrl } from '@/src/lib/authRedirect';
import { PASSWORD_RECOVERY_STORAGE_KEY } from '@/src/lib/authRecovery';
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

type SignedOutScreenProps = {
  initialErrorMessage?: string | null;
};

export function SignedOutScreen({ initialErrorMessage = null }: SignedOutScreenProps) {
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up' | 'password-reset'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pendingAuthMode, setPendingAuthMode] = useState<'sign-in' | 'sign-up' | null>(null);
  const [isSendingResetEmail, setIsSendingResetEmail] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialErrorMessage);
  const passwordInputRef = useRef<TextInput>(null);
  const isSubmitting = pendingAuthMode !== null || isSendingResetEmail;
  const isSignUp = authMode === 'sign-up';
  const authRedirectUrl = getAuthRedirectUrl();

  useEffect(() => {
    setErrorMessage(initialErrorMessage);
    setStatusMessage(null);
  }, [initialErrorMessage]);

  function switchAuthMode(nextAuthMode: 'sign-in' | 'sign-up' | 'password-reset') {
    setAuthMode(nextAuthMode);
    setPassword('');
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
        : await supabase.auth.signUp({
            email: normalizedEmail,
            password,
            options: {
              emailRedirectTo: authRedirectUrl,
            },
          });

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

  async function requestPasswordReset() {
    if (!supabase || isSubmitting) {
      return;
    }

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setStatusMessage(null);
      setErrorMessage('Enter your email first.');
      return;
    }

    setIsSendingResetEmail(true);
    setStatusMessage(null);
    setErrorMessage(null);

    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo: authRedirectUrl,
    });

    setIsSendingResetEmail(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setStatusMessage('Check your email for a password reset link.');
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
            {authMode === 'password-reset'
              ? 'Enter your email and we will send a reset link.'
              : isSignUp
                ? 'Create an account to find readers.'
                : 'Sign in to keep reading together.'}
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
              onSubmitEditing={() =>
                authMode === 'password-reset'
                  ? requestPasswordReset()
                  : passwordInputRef.current?.focus()
              }
              placeholder="Email"
              placeholderTextColor={palette.mutedInk}
              returnKeyType={authMode === 'password-reset' ? 'done' : 'next'}
              style={styles.input}
              value={email}
            />
            {authMode !== 'password-reset' ? (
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
            ) : null}
          </View>

          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
          {statusMessage ? <Text style={styles.successText}>{statusMessage}</Text> : null}

          <View style={styles.actions}>
            <Pressable
              disabled={isSubmitting}
              onPress={() =>
                authMode === 'password-reset' ? requestPasswordReset() : submitAuth(authMode)
              }
              style={[styles.button, isSubmitting && styles.disabled]}>
              <View style={styles.buttonContent}>
                {pendingAuthMode === authMode || isSendingResetEmail ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : null}
                <Text style={styles.buttonText}>
                  {authMode === 'password-reset'
                    ? 'Send reset link'
                    : isSignUp
                      ? 'Create account'
                      : 'Sign in'}
                </Text>
              </View>
            </Pressable>
            <Pressable
              disabled={isSubmitting}
              onPress={() =>
                switchAuthMode(
                  authMode === 'password-reset' ? 'sign-in' : isSignUp ? 'sign-in' : 'sign-up',
                )
              }
              style={[styles.secondaryButton, isSubmitting && styles.disabled]}>
              <Text style={styles.secondaryButtonText}>
                {authMode === 'password-reset'
                  ? 'Back to sign in'
                  : isSignUp
                    ? 'I already have an account'
                    : 'Create account'}
              </Text>
            </Pressable>
            {authMode === 'sign-in' ? (
              <Pressable
                disabled={isSubmitting}
                onPress={() => switchAuthMode('password-reset')}
                style={[styles.linkButton, isSubmitting && styles.disabled]}>
                <Text style={styles.linkButtonText}>Forgot password?</Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

type PasswordRecoveryScreenProps = {
  email: string | null;
};

export function PasswordRecoveryScreen({ email }: PasswordRecoveryScreenProps) {
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const confirmationInputRef = useRef<TextInput>(null);

  async function updatePassword() {
    if (!supabase || isUpdatingPassword) {
      return;
    }

    if (!password || !passwordConfirmation) {
      setErrorMessage('Enter and confirm your new password.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    if (password !== passwordConfirmation) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsUpdatingPassword(true);
    setErrorMessage(null);

    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setIsUpdatingPassword(false);
      setErrorMessage(error.message);
      return;
    }

    await AsyncStorage.removeItem(PASSWORD_RECOVERY_STORAGE_KEY);
    await supabase.auth.signOut();
    Alert.alert('Password updated', 'Sign in with your new password.');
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
          <Text style={styles.subtitle}>Set a new password</Text>
          <Text style={styles.body}>
            {email
              ? `Choose a new password for ${email}.`
              : 'Choose a new password for your account.'}
          </Text>

          <View style={styles.form}>
            <TextInput
              autoCapitalize="none"
              blurOnSubmit={false}
              onChangeText={(value) => {
                setPassword(value);
                setErrorMessage(null);
              }}
              onSubmitEditing={() => confirmationInputRef.current?.focus()}
              placeholder="New password"
              placeholderTextColor={palette.mutedInk}
              returnKeyType="next"
              secureTextEntry
              style={styles.input}
              value={password}
            />
            <TextInput
              autoCapitalize="none"
              onChangeText={(value) => {
                setPasswordConfirmation(value);
                setErrorMessage(null);
              }}
              onSubmitEditing={updatePassword}
              placeholder="Confirm new password"
              placeholderTextColor={palette.mutedInk}
              ref={confirmationInputRef}
              returnKeyType="done"
              secureTextEntry
              style={styles.input}
              value={passwordConfirmation}
            />
          </View>

          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

          <View style={styles.actions}>
            <Pressable
              disabled={isUpdatingPassword}
              onPress={updatePassword}
              style={[styles.button, isUpdatingPassword && styles.disabled]}>
              <View style={styles.buttonContent}>
                {isUpdatingPassword ? <ActivityIndicator color="#ffffff" size="small" /> : null}
                <Text style={styles.buttonText}>Update password</Text>
              </View>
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
    if (Platform.OS === 'web') {
      if (window.confirm('Sign out?\n\nYou can sign back in anytime.')) {
        void completeSignOut();
      }

      return;
    }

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
