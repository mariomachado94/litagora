import { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Screen } from '@/src/components/Screen';
import { seedBooks } from '@/src/data/seedBooks';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import {
  ActiveBookProfile,
  Book,
  ConnectionRequest,
  ConnectionRequestRow,
  DiscoverableReader,
  DiscoverableReaderRow,
  Match,
  MatchRow,
  Message,
  Profile,
  SeedBook,
} from '@/src/types/domain';

export function ConfigurationRequired() {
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

export function SignedOutScreen() {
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

export function SignedInScreen({ session }: { session: Session }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [activeBookProfile, setActiveBookProfile] = useState<ActiveBookProfile | null>(null);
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
        .select('id, display_name, age, bio')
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

  async function signOut() {
    await supabase?.auth.signOut();
  }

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
        }}
        onSignOut={signOut}
      />
    );
  }

  return (
    <MainAppScreen
      activeBook={activeBookProfile.books}
      displayName={profile.display_name}
      userId={session.user.id}
      onChangeActiveBook={() => setActiveBookProfile(null)}
      onSignOut={signOut}
    />
  );
}

function MainAppScreen({
  activeBook,
  displayName,
  userId,
  onChangeActiveBook,
  onSignOut,
}: {
  activeBook: Book;
  displayName: string;
  userId: string;
  onChangeActiveBook: () => void;
  onSignOut: () => void;
}) {
  const [activeView, setActiveView] = useState<'discover' | 'requests' | 'chats'>('discover');

  return (
    <Screen>
      <View style={styles.appContent}>
        <View style={styles.segmentedControl}>
          <Pressable
            onPress={() => setActiveView('discover')}
            style={[
              styles.segmentedButton,
              activeView === 'discover' && styles.segmentedButtonActive,
            ]}>
            <Text
              style={[
                styles.segmentedButtonText,
                activeView === 'discover' && styles.segmentedButtonTextActive,
              ]}>
              Discover
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveView('requests')}
            style={[
              styles.segmentedButton,
              activeView === 'requests' && styles.segmentedButtonActive,
            ]}>
            <Text
              style={[
                styles.segmentedButtonText,
                activeView === 'requests' && styles.segmentedButtonTextActive,
              ]}>
              Requests
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveView('chats')}
            style={[
              styles.segmentedButton,
              activeView === 'chats' && styles.segmentedButtonActive,
            ]}>
            <Text
              style={[
                styles.segmentedButtonText,
                activeView === 'chats' && styles.segmentedButtonTextActive,
              ]}>
              Chats
            </Text>
          </Pressable>
        </View>

        {activeView === 'discover' ? (
          <DiscoverScreen
            activeBook={activeBook}
            displayName={displayName}
            userId={userId}
            onChangeActiveBook={onChangeActiveBook}
            onSignOut={onSignOut}
          />
        ) : activeView === 'requests' ? (
          <RequestsScreen currentUserId={userId} />
        ) : (
          <ChatsScreen currentUserId={userId} />
        )}
      </View>
    </Screen>
  );
}

function ProfileSetupScreen({
  email,
  userId,
  onProfileSaved,
  onSignOut,
}: {
  email: string;
  userId: string;
  onProfileSaved: (profile: Profile) => void;
  onSignOut: () => void;
}) {
  const [displayName, setDisplayName] = useState('');
  const [age, setAge] = useState('');
  const [bio, setBio] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function saveProfile() {
    if (!supabase) {
      return;
    }

    const normalizedDisplayName = displayName.trim();
    const normalizedBio = bio.trim();
    const normalizedAge = age.trim();
    const parsedAge = normalizedAge ? Number.parseInt(normalizedAge, 10) : null;

    if (normalizedDisplayName.length < 2) {
      setErrorMessage('Display name must be at least 2 characters.');
      return;
    }

    if (normalizedAge && (!parsedAge || parsedAge < 13 || parsedAge > 120)) {
      setErrorMessage('Enter a valid age between 13 and 120.');
      return;
    }

    if (normalizedBio.length > 160) {
      setErrorMessage('Bio must be 160 characters or fewer.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          display_name: normalizedDisplayName,
          age: parsedAge,
          bio: normalizedBio || null,
        },
        { onConflict: 'id' },
      )
      .select('id, display_name, age, bio')
      .single();

    setIsSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    onProfileSaved(data);
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.content}>
        <Text style={styles.kicker}>Profile setup</Text>
        <Text style={styles.title}>Tell readers who you are.</Text>
        <Text style={styles.body}>Signed in as {email}</Text>

        <View style={styles.form}>
          <TextInput
            autoCapitalize="words"
            onChangeText={(value) => {
              setDisplayName(value);
              setErrorMessage(null);
            }}
            placeholder="Display name"
            placeholderTextColor={palette.mutedInk}
            returnKeyType="next"
            style={styles.input}
            value={displayName}
          />
          <TextInput
            keyboardType="number-pad"
            onChangeText={(value) => {
              setAge(value);
              setErrorMessage(null);
            }}
            placeholder="Age"
            placeholderTextColor={palette.mutedInk}
            style={styles.input}
            value={age}
          />
          <TextInput
            multiline
            onChangeText={(value) => {
              setBio(value);
              setErrorMessage(null);
            }}
            placeholder="Short bio"
            placeholderTextColor={palette.mutedInk}
            style={[styles.input, styles.textArea]}
            value={bio}
          />
        </View>

        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

        <View style={styles.actions}>
          <Pressable
            disabled={isSaving}
            onPress={saveProfile}
            style={[styles.button, isSaving && styles.disabled]}>
            <View style={styles.buttonContent}>
              {isSaving ? <ActivityIndicator color="#ffffff" size="small" /> : null}
              <Text style={styles.buttonText}>Save profile</Text>
            </View>
          </Pressable>
          <Pressable disabled={isSaving} onPress={onSignOut} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Sign out</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function ActiveBookSelectionScreen({
  displayName,
  userId,
  onActiveBookSelected,
  onSignOut,
}: {
  displayName: string;
  userId: string;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
  onSignOut: () => void;
}) {
  const [selectedExternalId, setSelectedExternalId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const visibleBooks = normalizedSearchQuery.length >= 1
    ? seedBooks.filter((book) =>
        [book.title, book.author].some((value) =>
          value?.toLowerCase().includes(normalizedSearchQuery),
        ),
      )
    : [];

  async function selectActiveBook(seedBook: SeedBook) {
    if (!supabase) {
      return;
    }

    setSelectedExternalId(seedBook.external_id);
    setErrorMessage(null);

    const { data: book, error: bookError } = await supabase
      .from('books')
      .upsert(seedBook, { onConflict: 'external_source,external_id' })
      .select('id, external_source, external_id, title, author, cover_url')
      .single();

    if (bookError) {
      setSelectedExternalId(null);
      setErrorMessage(bookError.message);
      return;
    }

    const { error: profileError } = await supabase.from('user_book_profiles').upsert(
      {
        user_id: userId,
        active_book_id: book.id,
        active_book_note: null,
        active_book_updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );

    setSelectedExternalId(null);

    if (profileError) {
      setErrorMessage(profileError.message);
      return;
    }

    onActiveBookSelected({
      active_book_id: book.id,
      active_book_note: null,
      books: book as Book,
    });
  }

  return (
    <Screen>
      <View style={styles.content}>
        <Text style={styles.kicker}>Currently reading</Text>
        <Text style={styles.title}>Pick your active book.</Text>
        <Text style={styles.body}>
          Hi {displayName}. This book controls who you can discover first.
        </Text>

        <View style={styles.searchBox}>
          <TextInput
            autoCapitalize="words"
            onChangeText={(value) => {
              setSearchQuery(value);
              setErrorMessage(null);
            }}
            placeholder="Search for a book"
            placeholderTextColor={palette.mutedInk}
            returnKeyType="search"
            style={styles.input}
            value={searchQuery}
          />
        </View>

        {searchQuery.trim() ? (
          <View style={styles.dropdown}>
            {visibleBooks.map((book, index) => {
              const isSelecting = selectedExternalId === book.external_id;

              return (
                <Pressable
                  disabled={selectedExternalId !== null}
                  key={book.external_id}
                  onPress={() => selectActiveBook(book)}
                  style={[
                    styles.dropdownOption,
                    index < visibleBooks.length - 1 && styles.dropdownOptionBorder,
                    selectedExternalId !== null && styles.disabled,
                  ]}>
                  <View style={styles.bookOptionText}>
                    <Text style={styles.bookTitle}>{book.title}</Text>
                    <Text style={styles.bookAuthor}>{book.author}</Text>
                  </View>
                  {isSelecting ? <ActivityIndicator color={palette.accent} size="small" /> : null}
                </Pressable>
              );
            })}
            {visibleBooks.length === 0 ? (
              <View style={styles.emptyDropdown}>
                <Text style={styles.emptyStateText}>No placeholder books match that search yet.</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

        <Pressable disabled={selectedExternalId !== null} onPress={onSignOut} style={styles.linkButton}>
          <Text style={styles.linkButtonText}>Sign out</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

function DiscoverScreen({
  activeBook,
  displayName,
  userId,
  onChangeActiveBook,
  onSignOut,
}: {
  activeBook: Book;
  displayName: string;
  userId: string;
  onChangeActiveBook: () => void;
  onSignOut: () => void;
}) {
  const [readers, setReaders] = useState<DiscoverableReader[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);
  const [isLoadingReaders, setIsLoadingReaders] = useState(true);
  const [readerError, setReaderError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadReaders() {
      if (!supabase) {
        return;
      }

      setIsLoadingReaders(true);
      setReaderError(null);

      const { data, error } = await supabase
        .from('user_book_profiles')
        .select(
          `
          user_id,
          profiles:user_id (
            id,
            display_name,
            age,
            bio
          )
        `,
        )
        .eq('active_book_id', activeBook.id)
        .neq('user_id', userId);

      if (!isMounted) {
        return;
      }

      if (error) {
        setReaderError(error.message);
      } else {
        const normalizedReaders = ((data ?? []) as DiscoverableReaderRow[]).map((reader) => ({
          user_id: reader.user_id,
          profiles: Array.isArray(reader.profiles) ? reader.profiles[0] ?? null : reader.profiles,
        }));

        setReaders(normalizedReaders);
      }

      setIsLoadingReaders(false);
    }

    loadReaders();

    return () => {
      isMounted = false;
    };
  }, [activeBook.id, userId]);

  if (selectedProfile) {
    return (
      <ProfileDetailScreen
        activeBook={activeBook}
        currentUserId={userId}
        onBack={() => setSelectedProfile(null)}
        profile={selectedProfile}
      />
    );
  }

  return (
    <View style={styles.appContent}>
      <Text style={styles.kicker}>Discovery</Text>
      <Text style={styles.title}>Readers on your book</Text>
      <View style={styles.activeBookCard}>
        <Text style={styles.cardLabel}>Your active book</Text>
        <Text style={styles.cardTitle}>{activeBook.title}</Text>
        <Text style={styles.cardMeta}>{activeBook.author}</Text>
      </View>

      {isLoadingReaders ? (
        <View style={styles.centeredPanel}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Finding readers</Text>
        </View>
      ) : null}

      {readerError ? <Text style={styles.errorText}>{readerError}</Text> : null}

      {!isLoadingReaders && !readerError && readers.length === 0 ? (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyTitle}>No readers here yet.</Text>
          <Text style={styles.emptyStateText}>
            When someone else sets {activeBook.title} as their active book, they will appear here.
          </Text>
        </View>
      ) : null}

      {!isLoadingReaders && !readerError && readers.length > 0 ? (
        <View style={styles.readerList}>
          {readers.map((reader) =>
            reader.profiles ? (
              <Pressable
                key={reader.user_id}
                onPress={() => setSelectedProfile(reader.profiles)}
                style={styles.readerCard}>
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarText}>
                    {reader.profiles.display_name.slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.readerCardBody}>
                  <Text style={styles.readerName}>
                    {reader.profiles.display_name}
                    {reader.profiles.age ? `, ${reader.profiles.age}` : ''}
                  </Text>
                  {reader.profiles.bio ? (
                    <Text style={styles.readerBio}>{reader.profiles.bio}</Text>
                  ) : (
                    <Text style={styles.readerBioMuted}>No bio yet.</Text>
                  )}
                </View>
              </Pressable>
            ) : null,
          )}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable onPress={onChangeActiveBook} style={styles.button}>
          <Text style={styles.buttonText}>Change active book</Text>
        </Pressable>
        <Pressable onPress={onSignOut} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Sign out as {displayName}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function ProfileDetailScreen({
  activeBook,
  currentUserId,
  onBack,
  profile,
}: {
  activeBook: Book;
  currentUserId: string;
  onBack: () => void;
  profile: Profile;
}) {
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const [requestStatus, setRequestStatus] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  async function sendConnectionRequest() {
    if (!supabase) {
      return;
    }

    setIsSendingRequest(true);
    setRequestStatus(null);
    setRequestError(null);

    const { error } = await supabase.from('connection_requests').insert({
      from_user_id: currentUserId,
      to_user_id: profile.id,
      anchor_book_id: activeBook.id,
      intro_message: null,
    });

    setIsSendingRequest(false);

    if (error) {
      setRequestError(error.message);
      return;
    }

    setRequestStatus('Request sent.');
  }

  return (
    <View style={styles.appContent}>
      <Pressable onPress={onBack} style={styles.linkButton}>
        <Text style={styles.linkButtonText}>Back to Discover</Text>
      </Pressable>

      <View style={styles.profileHero}>
        <View style={styles.largeAvatarPlaceholder}>
          <Text style={styles.largeAvatarText}>
            {profile.display_name.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.profileName}>
          {profile.display_name}
          {profile.age ? `, ${profile.age}` : ''}
        </Text>
        {profile.bio ? (
          <Text style={styles.profileBio}>{profile.bio}</Text>
        ) : (
          <Text style={styles.readerBioMuted}>No bio yet.</Text>
        )}
      </View>

      <View style={styles.activeBookCard}>
        <Text style={styles.cardLabel}>Shared active book</Text>
        <Text style={styles.cardTitle}>{activeBook.title}</Text>
        <Text style={styles.cardMeta}>{activeBook.author}</Text>
      </View>

      <View style={styles.emptyPanel}>
        <Text style={styles.emptyTitle}>Top books coming soon.</Text>
        <Text style={styles.emptyStateText}>
          This section will show taste and compatibility once top books are wired.
        </Text>
      </View>

      {requestError ? <Text style={styles.errorText}>{requestError}</Text> : null}
      {requestStatus ? <Text style={styles.successText}>{requestStatus}</Text> : null}

      <Pressable
        disabled={isSendingRequest || requestStatus !== null}
        onPress={sendConnectionRequest}
        style={[styles.button, (isSendingRequest || requestStatus !== null) && styles.disabled]}>
        <View style={styles.buttonContent}>
          {isSendingRequest ? <ActivityIndicator color="#ffffff" size="small" /> : null}
          <Text style={styles.buttonText}>{requestStatus ? 'Request sent' : 'Send request'}</Text>
        </View>
      </Pressable>
    </View>
  );
}

function RequestsScreen({ currentUserId }: { currentUserId: string }) {
  const [requests, setRequests] = useState<ConnectionRequest[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<ConnectionRequest | null>(null);
  const [isLoadingRequests, setIsLoadingRequests] = useState(true);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [acceptingRequestId, setAcceptingRequestId] = useState<string | null>(null);
  const [acceptStatus, setAcceptStatus] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadRequests() {
      if (!supabase) {
        return;
      }

      setIsLoadingRequests(true);
      setRequestError(null);

      const { data, error } = await supabase
        .from('connection_requests')
        .select(
          `
          id,
          from_user_id,
          to_user_id,
          anchor_book_id,
          intro_message,
          status,
          created_at,
          profiles:from_user_id (
            id,
            display_name,
            age,
            bio
          ),
          books:anchor_book_id (
            id,
            external_source,
            external_id,
            title,
            author,
            cover_url
          )
        `,
        )
        .eq('to_user_id', currentUserId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (!isMounted) {
        return;
      }

      if (error) {
        setRequestError(error.message);
      } else {
        const normalizedRequests = ((data ?? []) as ConnectionRequestRow[]).map((request) => ({
          ...request,
          profiles: Array.isArray(request.profiles)
            ? request.profiles[0] ?? null
            : request.profiles,
          books: Array.isArray(request.books) ? request.books[0] ?? null : request.books,
        }));

        setRequests(normalizedRequests);
      }

      setIsLoadingRequests(false);
    }

    loadRequests();

    return () => {
      isMounted = false;
    };
  }, [currentUserId]);

  async function acceptRequest(request: ConnectionRequest) {
    if (!supabase) {
      return;
    }

    setAcceptingRequestId(request.id);
    setAcceptStatus(null);
    setRequestError(null);

    const { error: requestUpdateError } = await supabase
      .from('connection_requests')
      .update({
        status: 'accepted',
        responded_at: new Date().toISOString(),
      })
      .eq('id', request.id);

    if (requestUpdateError) {
      setAcceptingRequestId(null);
      setRequestError(requestUpdateError.message);
      return;
    }

    const { error: matchInsertError } = await supabase.from('matches').insert({
      user_a_id: request.from_user_id,
      user_b_id: currentUserId,
      origin_book_id: request.anchor_book_id,
    });

    setAcceptingRequestId(null);

    if (matchInsertError) {
      setRequestError(matchInsertError.message);
      return;
    }

    setRequests((currentRequests) =>
      currentRequests.filter((currentRequest) => currentRequest.id !== request.id),
    );
    setAcceptStatus('Matched. Chat comes next.');
    setSelectedRequest(null);
  }

  if (selectedRequest?.profiles) {
    return (
      <RequestProfileDetailScreen
        acceptingRequestId={acceptingRequestId}
        onAcceptRequest={acceptRequest}
        onBack={() => setSelectedRequest(null)}
        request={selectedRequest}
        requestError={requestError}
      />
    );
  }

  return (
    <View style={styles.appContent}>
      <Text style={styles.kicker}>Requests</Text>
      <Text style={styles.title}>People reaching out</Text>

      {isLoadingRequests ? (
        <View style={styles.centeredPanel}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading requests</Text>
        </View>
      ) : null}

      {requestError ? <Text style={styles.errorText}>{requestError}</Text> : null}
      {acceptStatus ? <Text style={styles.successText}>{acceptStatus}</Text> : null}

      {!isLoadingRequests && !requestError && requests.length === 0 ? (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyTitle}>No pending requests.</Text>
          <Text style={styles.emptyStateText}>
            When someone asks to connect, their request will appear here.
          </Text>
        </View>
      ) : null}

      {!isLoadingRequests && requests.length > 0 ? (
        <View style={styles.readerList}>
          {requests.map((request) => (
            <View key={request.id} style={styles.requestCard}>
              <Pressable
                disabled={!request.profiles}
                onPress={() => setSelectedRequest(request)}
                style={styles.readerCard}>
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarText}>
                    {request.profiles?.display_name.slice(0, 1).toUpperCase() ?? '?'}
                  </Text>
                </View>
                <View style={styles.readerCardBody}>
                  <Text style={styles.readerName}>
                    {request.profiles?.display_name ?? 'Unknown reader'}
                    {request.profiles?.age ? `, ${request.profiles.age}` : ''}
                  </Text>
                  <Text style={styles.readerBio}>
                    Wants to connect about {request.books?.title ?? 'your active book'}
                  </Text>
                </View>
              </Pressable>

              <Pressable
                disabled={acceptingRequestId !== null}
                onPress={() => acceptRequest(request)}
                style={[styles.button, acceptingRequestId !== null && styles.disabled]}>
                <View style={styles.buttonContent}>
                  {acceptingRequestId === request.id ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : null}
                  <Text style={styles.buttonText}>Accept</Text>
                </View>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function RequestProfileDetailScreen({
  acceptingRequestId,
  onAcceptRequest,
  onBack,
  request,
  requestError,
}: {
  acceptingRequestId: string | null;
  onAcceptRequest: (request: ConnectionRequest) => void;
  onBack: () => void;
  request: ConnectionRequest;
  requestError: string | null;
}) {
  const profile = request.profiles;

  if (!profile) {
    return null;
  }

  return (
    <View style={styles.appContent}>
      <Pressable onPress={onBack} style={styles.linkButton}>
        <Text style={styles.linkButtonText}>Back to Requests</Text>
      </Pressable>

      <View style={styles.profileHero}>
        <View style={styles.largeAvatarPlaceholder}>
          <Text style={styles.largeAvatarText}>
            {profile.display_name.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.profileName}>
          {profile.display_name}
          {profile.age ? `, ${profile.age}` : ''}
        </Text>
        {profile.bio ? (
          <Text style={styles.profileBio}>{profile.bio}</Text>
        ) : (
          <Text style={styles.readerBioMuted}>No bio yet.</Text>
        )}
      </View>

      <View style={styles.activeBookCard}>
        <Text style={styles.cardLabel}>Request context</Text>
        <Text style={styles.cardTitle}>{request.books?.title ?? 'Shared book'}</Text>
        <Text style={styles.cardMeta}>{request.books?.author ?? 'Unknown author'}</Text>
      </View>

      <View style={styles.emptyPanel}>
        <Text style={styles.emptyTitle}>Top books coming soon.</Text>
        <Text style={styles.emptyStateText}>
          This section will show taste and compatibility once top books are wired.
        </Text>
      </View>

      {requestError ? <Text style={styles.errorText}>{requestError}</Text> : null}

      <Pressable
        disabled={acceptingRequestId !== null}
        onPress={() => onAcceptRequest(request)}
        style={[styles.button, acceptingRequestId !== null && styles.disabled]}>
        <View style={styles.buttonContent}>
          {acceptingRequestId === request.id ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : null}
          <Text style={styles.buttonText}>Accept request</Text>
        </View>
      </Pressable>
    </View>
  );
}

function ChatsScreen({ currentUserId }: { currentUserId: string }) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [isLoadingMatches, setIsLoadingMatches] = useState(true);
  const [matchError, setMatchError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadMatches() {
      if (!supabase) {
        return;
      }

      setIsLoadingMatches(true);
      setMatchError(null);

      const { data, error } = await supabase
        .from('matches')
        .select(
          `
          id,
          user_a_id,
          user_b_id,
          origin_book_id,
          created_at,
          userA:user_a_id (
            id,
            display_name,
            age,
            bio
          ),
          userB:user_b_id (
            id,
            display_name,
            age,
            bio
          ),
          books:origin_book_id (
            id,
            external_source,
            external_id,
            title,
            author,
            cover_url
          )
        `,
        )
        .or(`user_a_id.eq.${currentUserId},user_b_id.eq.${currentUserId}`)
        .order('created_at', { ascending: false });

      if (!isMounted) {
        return;
      }

      if (error) {
        setMatchError(error.message);
      } else {
        const normalizedMatches = ((data ?? []) as MatchRow[]).map((match) => ({
          ...match,
          userA: Array.isArray(match.userA) ? match.userA[0] ?? null : match.userA,
          userB: Array.isArray(match.userB) ? match.userB[0] ?? null : match.userB,
          books: Array.isArray(match.books) ? match.books[0] ?? null : match.books,
        }));

        setMatches(normalizedMatches);
      }

      setIsLoadingMatches(false);
    }

    loadMatches();

    return () => {
      isMounted = false;
    };
  }, [currentUserId]);

  if (selectedMatch) {
    return (
      <ChatThreadScreen
        currentUserId={currentUserId}
        match={selectedMatch}
        onBack={() => setSelectedMatch(null)}
      />
    );
  }

  return (
    <View style={styles.appContent}>
      <Text style={styles.kicker}>Chats</Text>
      <Text style={styles.title}>Your matches</Text>

      {isLoadingMatches ? (
        <View style={styles.centeredPanel}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading chats</Text>
        </View>
      ) : null}

      {matchError ? <Text style={styles.errorText}>{matchError}</Text> : null}

      {!isLoadingMatches && !matchError && matches.length === 0 ? (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyTitle}>No chats yet.</Text>
          <Text style={styles.emptyStateText}>
            Accepted requests become matches, and matches open chats here.
          </Text>
        </View>
      ) : null}

      {!isLoadingMatches && matches.length > 0 ? (
        <View style={styles.readerList}>
          {matches.map((match) => {
            const otherProfile = match.user_a_id === currentUserId ? match.userB : match.userA;

            return (
              <Pressable key={match.id} onPress={() => setSelectedMatch(match)} style={styles.readerCard}>
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarText}>
                    {otherProfile?.display_name.slice(0, 1).toUpperCase() ?? '?'}
                  </Text>
                </View>
                <View style={styles.readerCardBody}>
                  <Text style={styles.readerName}>
                    {otherProfile?.display_name ?? 'Unknown reader'}
                  </Text>
                  <Text style={styles.readerBio}>
                    Matched on {match.books?.title ?? 'a shared book'}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function ChatThreadScreen({
  currentUserId,
  match,
  onBack,
}: {
  currentUserId: string;
  match: Match;
  onBack: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageBody, setMessageBody] = useState('');
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const otherProfile = match.user_a_id === currentUserId ? match.userB : match.userA;

  useEffect(() => {
    let isMounted = true;

    async function loadMessages() {
      if (!supabase) {
        return;
      }

      setIsLoadingMessages(true);
      setMessageError(null);

      const { data, error } = await supabase
        .from('messages')
        .select('id, match_id, sender_id, body, created_at')
        .eq('match_id', match.id)
        .order('created_at', { ascending: true });

      if (!isMounted) {
        return;
      }

      if (error) {
        setMessageError(error.message);
      } else {
        setMessages((data ?? []) as Message[]);
      }

      setIsLoadingMessages(false);
    }

    loadMessages();

    return () => {
      isMounted = false;
    };
  }, [match.id]);

  async function sendMessage() {
    if (!supabase) {
      return;
    }

    const normalizedBody = messageBody.trim();

    if (!normalizedBody) {
      setMessageError('Write a message first.');
      return;
    }

    setIsSendingMessage(true);
    setMessageError(null);

    const { data, error } = await supabase
      .from('messages')
      .insert({
        match_id: match.id,
        sender_id: currentUserId,
        body: normalizedBody,
      })
      .select('id, match_id, sender_id, body, created_at')
      .single();

    setIsSendingMessage(false);

    if (error) {
      setMessageError(error.message);
      return;
    }

    setMessages((currentMessages) => [...currentMessages, data as Message]);
    setMessageBody('');
  }

  return (
    <View style={styles.appContent}>
      <Pressable onPress={onBack} style={styles.linkButton}>
        <Text style={styles.linkButtonText}>Back to Chats</Text>
      </Pressable>

      <View style={styles.activeBookCard}>
        <Text style={styles.cardLabel}>Chat with</Text>
        <Text style={styles.cardTitle}>{otherProfile?.display_name ?? 'Unknown reader'}</Text>
        <Text style={styles.cardMeta}>Matched on {match.books?.title ?? 'a shared book'}</Text>
      </View>

      {isLoadingMessages ? (
        <View style={styles.centeredPanel}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading messages</Text>
        </View>
      ) : null}

      {!isLoadingMessages && messages.length === 0 ? (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyTitle}>No messages yet.</Text>
          <Text style={styles.emptyStateText}>Start the conversation.</Text>
        </View>
      ) : null}

      {!isLoadingMessages && messages.length > 0 ? (
        <View style={styles.messageList}>
          {messages.map((message) => {
            const isMine = message.sender_id === currentUserId;

            return (
              <View
                key={message.id}
                style={[styles.messageBubble, isMine ? styles.myMessage : styles.theirMessage]}>
                <Text style={[styles.messageText, isMine && styles.myMessageText]}>
                  {message.body}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {messageError ? <Text style={styles.errorText}>{messageError}</Text> : null}

      <View style={styles.chatComposer}>
        <TextInput
          multiline
          onChangeText={(value) => {
            setMessageBody(value);
            setMessageError(null);
          }}
          placeholder="Write a message"
          placeholderTextColor={palette.mutedInk}
          style={[styles.input, styles.composerInput]}
          value={messageBody}
        />
        <Pressable
          disabled={isSendingMessage}
          onPress={sendMessage}
          style={[styles.button, isSendingMessage && styles.disabled]}>
          <View style={styles.buttonContent}>
            {isSendingMessage ? <ActivityIndicator color="#ffffff" size="small" /> : null}
            <Text style={styles.buttonText}>Send</Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

