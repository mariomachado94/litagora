import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { ActiveBookCard } from '@/src/components/ActiveBookCard';
import { LibraryCard } from '@/src/components/LibraryCard';
import { ProfileAvatar } from '@/src/components/ProfileAvatar';
import { TopBooksCard } from '@/src/components/TopBooksCard';
import { loadLibraryBooks } from '@/src/lib/libraryBooks';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ActiveBookProfile, Book, LibraryBook, Profile, TopBook } from '@/src/types/domain';

type SettingsScreenProps = {
  activeBookProfile: ActiveBookProfile & { books: Book };
  onChangeActiveBook: () => void;
  onEditLibrary: () => void;
  onEditProfile: () => void;
  onEditTopBooks: () => void;
  onSignOut: () => void;
  profile: Profile;
  userId: string;
};

export function SettingsScreen({
  activeBookProfile,
  onChangeActiveBook,
  onEditLibrary,
  onEditProfile,
  onEditTopBooks,
  onSignOut,
  profile,
  userId,
}: SettingsScreenProps) {
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [libraryBooksError, setLibraryBooksError] = useState<string | null>(null);
  const isFocused = useIsFocused();
  const topBooks = libraryBooks.filter(
    (libraryBook): libraryBook is TopBook => libraryBook.top_shelf_position !== null,
  );
  const locationEnabled = profile.location_enabled ?? false;
  const locationSummary = profile.location_label ?? 'Location name unavailable';

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    let isMounted = true;

    async function refreshLibraryBooks() {
      setLibraryBooksError(null);

      const { libraryBooks: nextLibraryBooks, errorMessage } = await loadLibraryBooks(userId);

      if (!isMounted) {
        return;
      }

      if (errorMessage) {
        setLibraryBooksError(errorMessage);
      } else {
        setLibraryBooks(nextLibraryBooks);
      }
    }

    refreshLibraryBooks();

    return () => {
      isMounted = false;
    };
  }, [isFocused, userId]);

  return (
    <ScrollView
      contentContainerStyle={styles.insetScrollContentWithTopSpacing}
      keyboardShouldPersistTaps="handled"
      style={styles.shellBody}>
      <View style={styles.profileHero}>
        <View style={styles.profileHeroHeader}>
          <View style={styles.profileHeroHeaderSpacer} />
          <ProfileAvatar profile={profile} size="large" />
          <Pressable onPress={onEditProfile} style={styles.activeBookChangeButton}>
            <Text style={styles.activeBookChangeButtonText}>Edit</Text>
          </Pressable>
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
        {locationEnabled ? (
          <View style={styles.profileLocationPanel}>
            <Ionicons color={palette.accentDark} name="location-outline" size={17} />
            <Text style={styles.profileLocationTitle}>{locationSummary}</Text>
            <Text style={styles.profileLocationMeta}>
              Discovery radius: {profile.radius_km ?? 25} km
            </Text>
          </View>
        ) : null}
      </View>

      <ActiveBookCard
        activeBook={activeBookProfile.books}
        activeBookNote={activeBookProfile.active_book_note}
        activeBookStatus={activeBookProfile.active_book_status}
        onChangeActiveBook={onChangeActiveBook}
      />
      <TopBooksCard showEmptySlotsWhenEmpty topBooks={topBooks} onPress={onEditTopBooks} />
      <LibraryCard libraryBooks={libraryBooks} onPress={onEditLibrary} />
      {libraryBooksError ? <Text style={styles.errorText}>{libraryBooksError}</Text> : null}

      <View style={styles.actions}>
        <Pressable onPress={onSignOut} style={styles.secondaryButton}>
          <Text style={styles.destructiveButtonText}>Sign out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
