import { useIsFocused } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  GestureResponderEvent,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ActiveBookCard } from '@/src/components/ActiveBookCard';
import { ActiveBookStatusPill } from '@/src/components/ActiveBookStatusPill';
import { BookArticlesCard } from '@/src/components/BookArticlesCard';
import { BookCover } from '@/src/components/BookCover';
import { LibraryCard } from '@/src/components/LibraryCard';
import { ProfileAvatar } from '@/src/components/ProfileAvatar';
import { ProfileLibraryBookModal } from '@/src/components/ProfileLibraryBookModal';
import { ProfilePhotoPreviewModal } from '@/src/components/ProfilePhotoPreviewModal';
import { TopBooksCard } from '@/src/components/TopBooksCard';
import {
  emptyClassifiedBookArticles,
  loadProfileBookContent,
} from '@/src/lib/bookArticles';
import { buildProfileBookBrowseList } from '@/src/lib/profileBookBrowseList';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import {
  ActiveBookStatus,
  Book,
  BookArticle,
  ClassifiedBookArticles,
  DiscoverableReader,
  DiscoverableReaderRow,
  LibraryBook,
  Profile,
  TopBook,
} from '@/src/types/domain';

function isDiscoverBook(book: unknown): book is Book {
  if (!book || typeof book !== 'object') {
    return false;
  }

  const candidateBook = book as Partial<Book>;

  return (
    typeof candidateBook.id === 'string' &&
    (candidateBook.external_source === 'open_library' ||
      candidateBook.external_source === 'google_books') &&
    typeof candidateBook.external_id === 'string' &&
    typeof candidateBook.title === 'string' &&
    (typeof candidateBook.author === 'string' || candidateBook.author === null) &&
    (typeof candidateBook.cover_url === 'string' || candidateBook.cover_url === null)
  );
}

function normalizeDiscoverTopBooks(topBooks: unknown): TopBook[] {
  if (!Array.isArray(topBooks)) {
    return [];
  }

  return topBooks
    .map((topBook) => {
      if (!topBook || typeof topBook !== 'object') {
        return null;
      }

      const libraryBook = topBook as Partial<TopBook>;

      if (
        typeof libraryBook.user_id !== 'string' ||
        typeof libraryBook.book_id !== 'string' ||
        typeof libraryBook.is_read !== 'boolean' ||
        typeof libraryBook.top_shelf_position !== 'number' ||
        typeof libraryBook.created_at !== 'string' ||
        typeof libraryBook.updated_at !== 'string' ||
        !isDiscoverBook(libraryBook.books)
      ) {
        return null;
      }

      return { ...libraryBook, books: libraryBook.books } as TopBook;
    })
    .filter((topBook): topBook is TopBook => topBook !== null)
    .sort((left, right) => left.top_shelf_position - right.top_shelf_position);
}

type DiscoverScreenProps = {
  activeBook: Book;
  activeBookNote: string | null;
  activeBookStatus: ActiveBookStatus;
  onChangeActiveBook: () => void;
  onOpenProfile: (reader: DiscoverableReader & { profiles: Profile }) => void;
  refreshKey: number;
  userId: string;
};

export function DiscoverScreen({
  activeBook,
  activeBookNote,
  activeBookStatus,
  onChangeActiveBook,
  onOpenProfile,
  refreshKey,
  userId,
}: DiscoverScreenProps) {
  const [readers, setReaders] = useState<DiscoverableReader[]>([]);
  const [isLoadingReaders, setIsLoadingReaders] = useState(true);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [isActiveBookPanelCollapsed, setIsActiveBookPanelCollapsed] = useState(true);
  const [expandedBioReaderIds, setExpandedBioReaderIds] = useState<Set<string>>(new Set());
  const [overflowingBioReaderIds, setOverflowingBioReaderIds] = useState<Set<string>>(new Set());
  const isFocused = useIsFocused();
  const loadSequenceRef = useRef(0);
  const hasVisibleReadersRef = useRef(false);
  const visibleReaders = readers.filter(
    (reader): reader is DiscoverableReader & { profiles: Profile } => reader.profiles !== null,
  );

  // Ignore stale loads from rapid tab switches while preserving visible rows during refetch.
  useEffect(() => {
    hasVisibleReadersRef.current = readers.length > 0;
  }, [readers.length]);

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    const loadSequence = loadSequenceRef.current + 1;
    loadSequenceRef.current = loadSequence;

    async function loadReaders() {
      if (!supabase) {
        setIsLoadingReaders(false);
        return;
      }

      setIsLoadingReaders(!hasVisibleReadersRef.current);
      setReaderError(null);

      const { data, error } = await supabase.rpc('discover_readers_for_book', {
        p_active_book_id: activeBook.id,
      });

      if (loadSequenceRef.current !== loadSequence) {
        return;
      }

      if (error) {
        setReaderError(error.message);
      } else {
        const normalizedReaders = ((data ?? []) as DiscoverableReaderRow[]).map((reader) => ({
          user_id: reader.user_id,
          active_book_status: reader.active_book_status,
          active_book_note: reader.active_book_note,
          distance_km: reader.distance_km,
          result_section: reader.result_section,
          top_books: normalizeDiscoverTopBooks(reader.top_books),
          profiles: {
            id: reader.profile_id,
            display_name: reader.display_name,
            age: reader.age,
            bio: reader.bio,
            photo_url: reader.photo_url,
            location_enabled: reader.location_enabled,
          },
        }));

        setReaders(normalizedReaders);
        hasVisibleReadersRef.current = normalizedReaders.length > 0;
      }

      setIsLoadingReaders(false);
    }

    loadReaders();

    return () => {
      loadSequenceRef.current += 1;
    };
  }, [activeBook.id, refreshKey, userId, isFocused]);

  function expandReaderBio(readerId: string, event?: GestureResponderEvent) {
    event?.stopPropagation();

    setExpandedBioReaderIds((currentReaderIds) => {
      const nextReaderIds = new Set(currentReaderIds);
      nextReaderIds.add(readerId);
      return nextReaderIds;
    });
  }

  function collapseReaderBio(readerId: string, event?: GestureResponderEvent) {
    event?.stopPropagation();

    setExpandedBioReaderIds((currentReaderIds) => {
      const nextReaderIds = new Set(currentReaderIds);
      nextReaderIds.delete(readerId);
      return nextReaderIds;
    });
  }

  function setReaderBioOverflow(readerId: string, isOverflowing: boolean) {
    setOverflowingBioReaderIds((currentReaderIds) => {
      if (currentReaderIds.has(readerId) === isOverflowing) {
        return currentReaderIds;
      }

      const nextReaderIds = new Set(currentReaderIds);

      if (isOverflowing) {
        nextReaderIds.add(readerId);
      } else {
        nextReaderIds.delete(readerId);
      }

      return nextReaderIds;
    });
  }

  return (
    <View style={styles.shellBody}>
      <ActiveBookCard
        activeBook={activeBook}
        activeBookNote={activeBookNote}
        activeBookStatus={activeBookStatus}
        isCollapsed={isActiveBookPanelCollapsed}
        onChangeActiveBook={onChangeActiveBook}
        onToggleCollapsed={() =>
          setIsActiveBookPanelCollapsed((currentValue) => !currentValue)
        }
        variant="discover"
      />

      {readerError ? (
        <Text style={[styles.errorText, styles.discoverInlineError]}>{readerError}</Text>
      ) : null}

      {!readerError ? (
        <FlatList
          contentContainerStyle={styles.discoverResultsListContent}
          data={visibleReaders}
          keyExtractor={(reader) => reader.user_id}
          ListEmptyComponent={
            isLoadingReaders ? (
              <View style={styles.centeredPanel}>
                <ActivityIndicator color={palette.accent} />
                <Text style={styles.mutedText}>Finding readers</Text>
              </View>
            ) : (
              <View style={styles.emptyPanel}>
                <Text style={styles.emptyTitle}>No readers for this book yet.</Text>
                <Text style={styles.emptyStateText}>
                  When another reader sets {activeBook.title} as their active book, they will show
                  up here.
                </Text>
              </View>
            )
          }
          renderItem={({ item: reader }) => {
            const profile = reader.profiles;
            const isBioExpanded = expandedBioReaderIds.has(reader.user_id);
            const isBioOverflowing = overflowingBioReaderIds.has(reader.user_id);
            const hasLocationMetadata =
              reader.distance_km !== null || reader.result_section === 'location_unknown';

            return (
              <Pressable
                onPress={() => onOpenProfile(reader)}
                style={[styles.readerCard, styles.discoveryReaderCard]}>
                <View style={styles.discoveryReaderCardMain}>
                  <ProfileAvatar profile={profile} />
                  <View style={styles.readerCardBody}>
                    <View style={styles.readerCardHeader}>
                      <View style={styles.readerNameStatusGroup}>
                        <Text
                          style={[
                            styles.readerName,
                            hasLocationMetadata && styles.readerNameWithLocationMetadata,
                          ]}>
                          {profile.display_name}
                          {profile.age ? `, ${profile.age}` : ''}
                        </Text>
                        {profile.bio ? (
                          <>
                            <Text
                              onTextLayout={(event) =>
                                setReaderBioOverflow(
                                  reader.user_id,
                                  event.nativeEvent.lines.length > 2,
                                )
                              }
                              style={[styles.readerBio, styles.readerBioMeasure]}>
                              {profile.bio}
                            </Text>
                            <Text
                              numberOfLines={isBioExpanded ? undefined : 2}
                              style={styles.readerBio}>
                              {profile.bio}
                              {isBioExpanded && isBioOverflowing ? (
                                <Text
                                  onPress={(event) => collapseReaderBio(reader.user_id, event)}
                                  style={styles.readerBioReadMore}>
                                  {' '}
                                  Read Less
                                </Text>
                              ) : null}
                            </Text>
                            {!isBioExpanded && isBioOverflowing ? (
                              <Text
                                onPress={(event) => expandReaderBio(reader.user_id, event)}
                                style={styles.readerBioReadMore}>
                                Read More
                              </Text>
                            ) : null}
                          </>
                        ) : null}
                      </View>
                      {reader.distance_km !== null ? (
                        <Text style={styles.readerDistanceText}>
                          {Math.max(1, Math.round(reader.distance_km))} km away
                        </Text>
                      ) : reader.result_section === 'location_unknown' ? (
                        <View style={styles.readerLocationUnknownBadge}>
                          <Ionicons
                            color={palette.mutedInk}
                            name="location-outline"
                            size={13}
                          />
                          <Text style={styles.readerLocationUnknownText}>Unknown</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
                <View style={styles.discoveryReaderNowReadingSection}>
                  <Text numberOfLines={1} style={styles.discoveryReaderStatusBookTitle}>
                    {activeBook.title}
                  </Text>
                  <View style={styles.discoveryReaderStatusRow}>
                    <ActiveBookStatusPill status={reader.active_book_status} />
                  </View>
                </View>
                {reader.active_book_note ? (
                  <View style={styles.readerActiveBookNoteBox}>
                    <Text style={styles.readerActiveBookNoteLabel}>Context:</Text>
                    <Text style={styles.readerActiveBookNoteText}>{reader.active_book_note}</Text>
                  </View>
                ) : null}
                {reader.top_books.length > 0 ? (
                  <View style={styles.discoveryTopBooksSection}>
                    <Text style={styles.cardLabel}>Top Book Shelf</Text>
                    <View style={styles.discoveryTopBookShelf}>
                      {reader.top_books.map((topBook, index) => (
                        <View key={topBook.book_id} style={styles.discoveryTopBookCoverSlot}>
                          <BookCover
                            coverUrl={topBook.books?.cover_url}
                            fallback={index + 1}
                            title={topBook.books?.title}
                            variant="discoveryShelf"
                          />
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </Pressable>
            );
          }}
          style={styles.shellBody}
        />
      ) : null}
    </View>
  );
}

type ProfileDetailScreenProps = {
  activeBook: Book | null;
  activeBookNote: string | null;
  activeBookStatus: ActiveBookStatus | null;
  contextLabel?: string;
  currentUserId: string;
  onOpenArticle?: (article: BookArticle) => void;
  profile: Profile;
  showRequestAction?: boolean;
};

type ProfileActionState = 'checking' | 'connected' | 'pending' | 'can-send';

export function ProfileDetailScreen({
  activeBook,
  activeBookNote,
  activeBookStatus,
  contextLabel = 'Now reading',
  currentUserId,
  onOpenArticle,
  profile,
  showRequestAction = true,
}: ProfileDetailScreenProps) {
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestIntroMessage, setRequestIntroMessage] = useState('');
  const [isRequestModalVisible, setIsRequestModalVisible] = useState(false);
  const [isProfilePhotoPreviewVisible, setIsProfilePhotoPreviewVisible] = useState(false);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [libraryBooksError, setLibraryBooksError] = useState<string | null>(null);
  const [bookArticles, setBookArticles] = useState<ClassifiedBookArticles>(
    emptyClassifiedBookArticles,
  );
  const [bookArticlesError, setBookArticlesError] = useState<string | null>(null);
  const [selectedLibraryBookId, setSelectedLibraryBookId] = useState<string | null>(null);
  const [profileActionState, setProfileActionState] = useState<ProfileActionState>(
    showRequestAction ? 'checking' : 'can-send',
  );
  const topBooks = libraryBooks.filter(
    (libraryBook): libraryBook is TopBook => libraryBook.top_shelf_position !== null,
  );
  const profileBookBrowseList = useMemo(
    () =>
      buildProfileBookBrowseList({
        activeBook,
        activeBookStatus,
        libraryBooks,
        userId: profile.id,
      }),
    [activeBook, activeBookStatus, libraryBooks, profile.id],
  );
  const articlesByBookId = useMemo(
    () =>
      new Map(
        [...bookArticles.top, ...bookArticles.library, ...bookArticles.archive].map((article) => [
          article.book_id,
          article,
        ]),
      ),
    [bookArticles],
  );

  useEffect(() => {
    let isMounted = true;

    async function refreshProfileBooks() {
      setLibraryBooksError(null);
      setBookArticlesError(null);

      const {
        articles,
        articlesErrorMessage,
        libraryBooks: nextLibraryBooks,
        libraryBooksErrorMessage,
      } = await loadProfileBookContent(profile.id);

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
  }, [profile.id]);

  useEffect(() => {
    if (!showRequestAction || !supabase) {
      setProfileActionState('can-send');
      return;
    }

    const client = supabase;
    let isMounted = true;

    async function refreshConnectionStatus() {
      setProfileActionState('checking');
      setRequestError(null);

      const { data: matchData, error: matchError } = await client
        .from('matches')
        .select('id')
        .or(
          `and(user_a_id.eq.${currentUserId},user_b_id.eq.${profile.id}),and(user_a_id.eq.${profile.id},user_b_id.eq.${currentUserId})`,
        )
        .limit(1);

      if (!isMounted) {
        return;
      }

      if (matchError) {
        setRequestError(matchError.message);
        setProfileActionState('can-send');
        return;
      }

      if ((matchData ?? []).length > 0) {
        setProfileActionState('connected');
        return;
      }

      const { data: requestData, error: requestError } = await client
        .from('connection_requests')
        .select('id')
        .eq('status', 'pending')
        .or(
          `and(from_user_id.eq.${currentUserId},to_user_id.eq.${profile.id}),and(from_user_id.eq.${profile.id},to_user_id.eq.${currentUserId})`,
        )
        .limit(1);

      if (!isMounted) {
        return;
      }

      if (requestError) {
        setRequestError(requestError.message);
        setProfileActionState('can-send');
      } else {
        setProfileActionState((requestData ?? []).length > 0 ? 'pending' : 'can-send');
      }
    }

    refreshConnectionStatus();

    return () => {
      isMounted = false;
    };
  }, [currentUserId, profile.id, showRequestAction]);

  function openRequestModal() {
    setRequestError(null);
    setIsRequestModalVisible(true);
  }

  function closeRequestModal() {
    if (isSendingRequest) {
      return;
    }

    setIsRequestModalVisible(false);
    setRequestIntroMessage('');
    setRequestError(null);
  }

  async function sendConnectionRequest() {
    if (!supabase) {
      return;
    }

    const normalizedIntroMessage = requestIntroMessage.trim();

    setIsSendingRequest(true);
    setRequestError(null);

    const { error } = await supabase.from('connection_requests').insert({
      from_user_id: currentUserId,
      to_user_id: profile.id,
      anchor_book_id: activeBook?.id ?? null,
      intro_message: normalizedIntroMessage || null,
    });

    setIsSendingRequest(false);

    if (error) {
      setRequestError(error.message);
      return;
    }

    setProfileActionState('pending');
    setRequestIntroMessage('');
    setIsRequestModalVisible(false);
  }

  return (
    <ScrollView
      contentContainerStyle={styles.insetScrollContentWithTopSpacing}
      keyboardShouldPersistTaps="handled"
      style={styles.shellBody}>
      <View style={styles.profileHero}>
        {profile.photo_url ? (
          <Pressable
            onPress={() => setIsProfilePhotoPreviewVisible(true)}
            style={styles.profilePhotoPreviewTrigger}>
            <ProfileAvatar profile={profile} size="large" />
          </Pressable>
        ) : (
          <ProfileAvatar profile={profile} size="large" />
        )}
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

      {showRequestAction && requestError ? <Text style={styles.errorText}>{requestError}</Text> : null}
      {showRequestAction && profileActionState === 'checking' ? (
        <View style={[styles.connectionStatusLabel, styles.disabled]}>
          <ActivityIndicator color={palette.accent} size="small" />
          <Text style={styles.connectionStatusLabelText}>Checking connection</Text>
        </View>
      ) : null}

      {showRequestAction && profileActionState === 'connected' ? (
        <View style={styles.connectionStatusLabel}>
          <Text style={styles.connectionStatusLabelText}>Connected</Text>
        </View>
      ) : null}

      {showRequestAction && profileActionState === 'pending' ? (
        <View style={styles.connectionStatusLabel}>
          <Text style={styles.connectionStatusLabelText}>Connection request pending</Text>
        </View>
      ) : null}

      {showRequestAction && profileActionState === 'can-send' ? (
        <Pressable
          disabled={isSendingRequest}
          onPress={openRequestModal}
          style={[styles.button, isSendingRequest && styles.disabled]}>
          <View style={styles.buttonContent}>
            {isSendingRequest ? <ActivityIndicator color="#ffffff" size="small" /> : null}
            <Text style={styles.buttonText}>Connection request</Text>
          </View>
        </Pressable>
      ) : null}

      {activeBook ? (
        <ActiveBookCard
          activeBook={activeBook}
          activeBookNote={activeBookNote}
          activeBookStatus={activeBookStatus}
          label={contextLabel}
          onPressCover={() => setSelectedLibraryBookId(activeBook.id)}
        />
      ) : null}

      {topBooks.length > 0 ? (
        <TopBooksCard
          onBookPress={(libraryBook) => setSelectedLibraryBookId(libraryBook.book_id)}
          topBooks={topBooks}
        />
      ) : null}
      {bookArticles.top.length > 0 && onOpenArticle ? (
        <BookArticlesCard
          articles={bookArticles.top}
          emptyText="No top book articles"
          onArticlePress={onOpenArticle}
          title="Top Book Articles"
        />
      ) : null}
      {libraryBooks.length > 0 ? (
        <LibraryCard
          libraryBooks={libraryBooks}
          onBookPress={(libraryBook) => setSelectedLibraryBookId(libraryBook.book_id)}
        />
      ) : null}
      {bookArticles.library.length > 0 && onOpenArticle ? (
        <BookArticlesCard
          articles={bookArticles.library}
          emptyText="No library articles"
          onArticlePress={onOpenArticle}
          title="Library Articles"
        />
      ) : null}
      {libraryBooksError ? <Text style={styles.errorText}>{libraryBooksError}</Text> : null}
      {bookArticlesError ? <Text style={styles.errorText}>{bookArticlesError}</Text> : null}

      <Modal
        animationType="fade"
        onRequestClose={closeRequestModal}
        transparent
        visible={isRequestModalVisible}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}>
          <View style={styles.requestIntroModal}>
            <Text style={styles.modalTitle}>Send connection request</Text>
            <Text style={styles.modalBody}>
              Add an optional first message to {profile.display_name}.
            </Text>
            <TextInput
              multiline
              onChangeText={(value) => {
                setRequestIntroMessage(value);
                setRequestError(null);
              }}
              placeholder="Hey, how are you liking the book so far?"
              placeholderTextColor={palette.mutedInk}
              style={[styles.input, styles.requestIntroInput]}
              textAlignVertical="top"
              value={requestIntroMessage}
            />
            {requestError ? <Text style={styles.errorText}>{requestError}</Text> : null}
            <View style={styles.requestIntroModalActions}>
              <View style={styles.requestIntroModalActionSlot}>
                <Pressable
                  disabled={isSendingRequest}
                  onPress={closeRequestModal}
                  style={[styles.secondaryButton, styles.requestIntroModalAction]}>
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </Pressable>
              </View>
              <View style={styles.requestIntroModalActionSlot}>
                <Pressable
                  disabled={isSendingRequest}
                  onPress={sendConnectionRequest}
                  style={[
                    styles.button,
                    styles.requestIntroModalAction,
                    isSendingRequest && styles.disabled,
                  ]}>
                  <View style={styles.buttonContent}>
                    {isSendingRequest ? <ActivityIndicator color="#ffffff" size="small" /> : null}
                    <Text style={styles.buttonText}>Send</Text>
                  </View>
                </Pressable>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <ProfilePhotoPreviewModal
        onClose={() => setIsProfilePhotoPreviewVisible(false)}
        profile={profile}
        visible={isProfilePhotoPreviewVisible}
      />

      {selectedLibraryBookId ? (
        <ProfileLibraryBookModal
          articlesByBookId={articlesByBookId}
          featuredBookLabel={contextLabel}
          initialBookId={selectedLibraryBookId}
          libraryBooks={profileBookBrowseList}
          libraryTitle={`${profile.display_name}'s Library`}
          nowReadingBookId={activeBook?.id ?? null}
          onClose={() => setSelectedLibraryBookId(null)}
          onOpenArticle={onOpenArticle}
          visible={Boolean(selectedLibraryBookId)}
        />
      ) : null}
    </ScrollView>
  );
}
