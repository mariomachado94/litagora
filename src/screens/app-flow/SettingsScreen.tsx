import { useIsFocused } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { ActiveBookCard } from "@/src/components/ActiveBookCard";
import { BookArticlesCard } from "@/src/components/BookArticlesCard";
import { LibraryCard } from "@/src/components/LibraryCard";
import { ProfileAvatar } from "@/src/components/ProfileAvatar";
import { ProfileLibraryBookModal } from "@/src/components/ProfileLibraryBookModal";
import { TopBooksCard } from "@/src/components/TopBooksCard";
import {
  emptyClassifiedBookArticles,
  loadProfileBookContent,
} from "@/src/lib/bookArticles";
import { buildProfileBookBrowseList } from "@/src/lib/profileBookBrowseList";
import { styles } from "@/src/styles/appStyles";
import { palette } from "@/src/theme/palette";
import {
  ActiveBookProfile,
  Book,
  BookArticle,
  BookArticleSection,
  ClassifiedBookArticles,
  LibraryBook,
  Profile,
  TopBook,
} from "@/src/types/domain";

type SettingsScreenProps = {
  activeBookProfile: ActiveBookProfile & { books: Book };
  onChangeActiveBook: () => void;
  onEditLibrary: () => void;
  onEditProfile: () => void;
  onEditTopBooks: () => void;
  onManageArticles: (section: Exclude<BookArticleSection, "archive">) => void;
  onOpenArticle: (article: BookArticle) => void;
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
  onManageArticles,
  onOpenArticle,
  onSignOut,
  profile,
  userId,
}: SettingsScreenProps) {
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [bookArticles, setBookArticles] = useState<ClassifiedBookArticles>(
    emptyClassifiedBookArticles,
  );
  const [libraryBooksError, setLibraryBooksError] = useState<string | null>(
    null,
  );
  const [bookArticlesError, setBookArticlesError] = useState<string | null>(
    null,
  );
  const [selectedLibraryBookId, setSelectedLibraryBookId] = useState<
    string | null
  >(null);
  const isFocused = useIsFocused();
  const topBooks = libraryBooks.filter(
    (libraryBook): libraryBook is TopBook =>
      libraryBook.top_shelf_position !== null,
  );
  const profileBookBrowseList = useMemo(
    () =>
      buildProfileBookBrowseList({
        activeBook: activeBookProfile.books,
        activeBookStatus: activeBookProfile.active_book_status,
        libraryBooks,
        userId,
      }),
    [
      activeBookProfile.active_book_status,
      activeBookProfile.books,
      libraryBooks,
      userId,
    ],
  );
  const articlesByBookId = useMemo(
    () =>
      new Map(
        [
          ...bookArticles.top,
          ...bookArticles.library,
          ...bookArticles.archive,
        ].map((article) => [article.book_id, article]),
      ),
    [bookArticles],
  );
  const locationEnabled = profile.location_enabled ?? false;
  const locationSummary = profile.location_label ?? "Location name unavailable";

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    let isMounted = true;

    async function refreshProfileBooks() {
      setLibraryBooksError(null);
      setBookArticlesError(null);

      const {
        articles,
        articlesErrorMessage,
        libraryBooks: nextLibraryBooks,
        libraryBooksErrorMessage,
      } = await loadProfileBookContent(userId);

      if (!isMounted) {
        return;
      }

      if (libraryBooksErrorMessage) {
        setLibraryBooksError(libraryBooksErrorMessage);
      } else {
        setLibraryBooks(nextLibraryBooks);
      }

      if (articlesErrorMessage) {
        setBookArticlesError(articlesErrorMessage);
      } else {
        setBookArticles(articles);
      }
    }

    refreshProfileBooks();

    return () => {
      isMounted = false;
    };
  }, [isFocused, userId]);

  return (
    <ScrollView
      contentContainerStyle={styles.insetScrollContentWithTopSpacing}
      keyboardShouldPersistTaps="handled"
      style={styles.shellBody}
    >
      <View style={styles.profileHero}>
        <View style={styles.profileHeroHeader}>
          <View style={styles.profileHeroHeaderSpacer} />
          <ProfileAvatar profile={profile} size="large" />
          <Pressable
            onPress={onEditProfile}
            style={styles.activeBookChangeButton}
          >
            <Text style={styles.activeBookChangeButtonText}>Edit</Text>
          </Pressable>
        </View>
        <Text style={styles.profileName}>
          {profile.display_name}
          {profile.age ? `, ${profile.age}` : ""}
        </Text>
        {profile.bio ? (
          <Text style={styles.profileBio}>{profile.bio}</Text>
        ) : (
          <Text style={styles.readerBioMuted}>No bio yet.</Text>
        )}
        {locationEnabled ? (
          <View style={styles.profileLocationPanel}>
            <Ionicons
              color={palette.accentDark}
              name="location-outline"
              size={17}
            />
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
        onPressCover={(activeBook) => setSelectedLibraryBookId(activeBook.id)}
      />
      <TopBooksCard
        onBookPress={(libraryBook) =>
          setSelectedLibraryBookId(libraryBook.book_id)
        }
        showEmptySlotsWhenEmpty
        topBooks={topBooks}
        onPress={onEditTopBooks}
      />
      <BookArticlesCard
        actionLabel={bookArticles.top.length > 0 ? "Edit" : "Add"}
        articles={bookArticles.top}
        emptyText="Write about a book on your top book shelf"
        onActionPress={() => onManageArticles("top")}
        onArticlePress={onOpenArticle}
        title="Top Book Articles"
      />
      <LibraryCard
        libraryBooks={libraryBooks}
        onBookPress={(libraryBook) =>
          setSelectedLibraryBookId(libraryBook.book_id)
        }
        onPress={onEditLibrary}
      />
      <BookArticlesCard
        actionLabel={bookArticles.library.length > 0 ? "Edit" : "Add"}
        articles={bookArticles.library}
        emptyText="Write about a book in your library"
        onActionPress={() => onManageArticles("library")}
        onArticlePress={onOpenArticle}
        title="Library Articles"
      />
      {bookArticles.archive.length > 0 ? (
        <BookArticlesCard
          articles={bookArticles.archive}
          emptyText="No archived articles"
          onArticlePress={onOpenArticle}
          title="Archived Articles"
        />
      ) : null}
      {libraryBooksError ? (
        <Text style={styles.errorText}>{libraryBooksError}</Text>
      ) : null}
      {bookArticlesError ? (
        <Text style={styles.errorText}>{bookArticlesError}</Text>
      ) : null}

      <View style={styles.actions}>
        <Pressable onPress={onSignOut} style={styles.secondaryButton}>
          <Text style={styles.destructiveButtonText}>Sign out</Text>
        </Pressable>
      </View>

      {selectedLibraryBookId ? (
        <ProfileLibraryBookModal
          articlesByBookId={articlesByBookId}
          initialBookId={selectedLibraryBookId}
          libraryBooks={profileBookBrowseList}
          libraryTitle={`${profile.display_name}'s Library`}
          nowReadingBookId={activeBookProfile.books.id}
          onClose={() => setSelectedLibraryBookId(null)}
          onOpenArticle={onOpenArticle}
          visible={Boolean(selectedLibraryBookId)}
        />
      ) : null}
    </ScrollView>
  );
}
