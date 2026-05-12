import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { Book, DiscoverableReader, DiscoverableReaderRow, Profile } from '@/src/types/domain';

type DiscoverScreenProps = {
  activeBook: Book;
  displayName: string;
  userId: string;
  onChangeActiveBook: () => void;
  onSignOut: () => void;
};

export function DiscoverScreen({
  activeBook,
  displayName,
  userId,
  onChangeActiveBook,
  onSignOut,
}: DiscoverScreenProps) {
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

type ProfileDetailScreenProps = {
  activeBook: Book;
  currentUserId: string;
  onBack: () => void;
  profile: Profile;
};

function ProfileDetailScreen({
  activeBook,
  currentUserId,
  onBack,
  profile,
}: ProfileDetailScreenProps) {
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
