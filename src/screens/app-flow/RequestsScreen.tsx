import { useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { BookArticlesCard } from '@/src/components/BookArticlesCard';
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
  BookArticle,
  ClassifiedBookArticles,
  ConnectionRequest,
  ConnectionRequestRow,
  LibraryBook,
  TopBook,
} from '@/src/types/domain';

type RequestsScreenProps = {
  currentUserId: string;
  onOpenRequest: (request: ConnectionRequest) => void;
  onPendingCountChange?: (count: number) => void;
  refreshKey: number;
};

async function acceptConnectionRequest(request: ConnectionRequest) {
  if (!supabase) {
    return { errorMessage: null };
  }

  const { error } = await supabase.rpc('accept_connection_request', {
    p_request_id: request.id,
  });

  return { errorMessage: error?.message ?? null };
}

async function rejectConnectionRequest({
  currentUserId,
  request,
}: {
  currentUserId: string;
  request: ConnectionRequest;
}) {
  if (!supabase) {
    return { errorMessage: null };
  }

  const { data, error } = await supabase
    .from('connection_requests')
    .update({
      status: 'declined',
      responded_at: new Date().toISOString(),
    })
    .eq('id', request.id)
    .eq('to_user_id', currentUserId)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle();

  if (!error && !data) {
    return { errorMessage: 'Connection request is no longer pending.' };
  }

  return { errorMessage: error?.message ?? null };
}

export function RequestsScreen({
  currentUserId,
  onOpenRequest,
  onPendingCountChange,
  refreshKey,
}: RequestsScreenProps) {
  const [requests, setRequests] = useState<ConnectionRequest[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(true);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [acceptingRequestId, setAcceptingRequestId] = useState<string | null>(null);
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const isFocused = useIsFocused();

  useEffect(() => {
    if (!isFocused) {
      return;
    }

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
            bio,
            photo_url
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
        onPendingCountChange?.(normalizedRequests.length);
      }

      setIsLoadingRequests(false);
    }

    loadRequests();

    return () => {
      isMounted = false;
    };
  }, [currentUserId, isFocused, onPendingCountChange, refreshKey]);

  async function acceptRequest(request: ConnectionRequest) {
    if (!supabase) {
      return;
    }

    setAcceptingRequestId(request.id);
    setRequestError(null);

    const { errorMessage } = await acceptConnectionRequest(request);

    setAcceptingRequestId(null);

    if (errorMessage) {
      setRequestError(errorMessage);
      return;
    }

    setRequests((currentRequests) =>
      currentRequests.filter((currentRequest) => currentRequest.id !== request.id),
    );
    onPendingCountChange?.(Math.max(0, requests.length - 1));
  }

  async function rejectRequest(request: ConnectionRequest) {
    if (!supabase) {
      return;
    }

    setRejectingRequestId(request.id);
    setRequestError(null);

    const { errorMessage } = await rejectConnectionRequest({ currentUserId, request });

    setRejectingRequestId(null);

    if (errorMessage) {
      setRequestError(errorMessage);
      return;
    }

    setRequests((currentRequests) =>
      currentRequests.filter((currentRequest) => currentRequest.id !== request.id),
    );
    onPendingCountChange?.(Math.max(0, requests.length - 1));
  }

  return (
    <View style={styles.insetContentWithTopSpacing}>
      {isLoadingRequests ? (
        <View style={styles.centeredPanel}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading connection requests</Text>
        </View>
      ) : null}

      {requestError ? <Text style={styles.errorText}>{requestError}</Text> : null}

      {!isLoadingRequests && !requestError && requests.length === 0 ? (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyTitle}>No pending connection requests.</Text>
          <Text style={styles.emptyStateText}>
            When someone asks to connect, their connection request will appear here.
          </Text>
        </View>
      ) : null}

      {!isLoadingRequests && requests.length > 0 ? (
        <View style={styles.readerList}>
          {requests.map((request) => {
            const profile = request.profiles;

            return (
              <View key={request.id} style={styles.requestCard}>
                <Pressable
                  disabled={!profile}
                  onPress={() => onOpenRequest(request)}
                  style={styles.requestProfileRow}>
                  <ProfileAvatar profile={profile} />
                  <View style={styles.readerCardBody}>
                    <Text style={styles.readerName}>
                      {profile?.display_name ?? 'Unknown reader'}
                      {profile?.age ? `, ${profile.age}` : ''}
                    </Text>
                    <Text style={styles.readerBio}>
                      Wants to connect on {request.books?.title ?? 'your active book'}
                    </Text>
                  </View>
                </Pressable>

                {request.intro_message ? (
                  <View style={styles.readerActiveBookNoteBox}>
                    <Text style={styles.readerActiveBookNoteText}>{request.intro_message}</Text>
                  </View>
                ) : null}

                <View style={styles.requestCardActions}>
                  <View style={styles.requestCardActionSlot}>
                    <Pressable
                      disabled={acceptingRequestId !== null || rejectingRequestId !== null}
                      onPress={() => rejectRequest(request)}
                      style={[
                        styles.secondaryButton,
                        styles.requestRejectButton,
                        styles.requestCardActionButton,
                        (acceptingRequestId !== null || rejectingRequestId !== null) && styles.disabled,
                      ]}>
                      <View style={styles.buttonContent}>
                        {rejectingRequestId === request.id ? (
                          <ActivityIndicator
                            color={styles.requestRejectButtonText.color}
                            size="small"
                          />
                        ) : null}
                        <Text style={styles.requestRejectButtonText}>Reject</Text>
                      </View>
                    </Pressable>
                  </View>
                  <View style={styles.requestCardActionSlot}>
                    <Pressable
                      disabled={acceptingRequestId !== null || rejectingRequestId !== null}
                      onPress={() => acceptRequest(request)}
                      style={[
                        styles.button,
                        styles.requestCardActionButton,
                        (acceptingRequestId !== null || rejectingRequestId !== null) && styles.disabled,
                      ]}>
                      <View style={styles.buttonContent}>
                        {acceptingRequestId === request.id ? (
                          <ActivityIndicator color="#ffffff" size="small" />
                        ) : null}
                        <Text style={styles.buttonText}>Accept</Text>
                      </View>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

type RequestDetailScreenProps = {
  currentUserId: string;
  onAccepted: () => void;
  onOpenArticle: (article: BookArticle) => void;
  onRejected: () => void;
  request: ConnectionRequest;
};

export function RequestDetailScreen({
  currentUserId,
  onAccepted,
  onOpenArticle,
  onRejected,
  request,
}: RequestDetailScreenProps) {
  const [isAcceptingRequest, setIsAcceptingRequest] = useState(false);
  const [isRejectingRequest, setIsRejectingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [isProfilePhotoPreviewVisible, setIsProfilePhotoPreviewVisible] = useState(false);
  const [selectedLibraryBookId, setSelectedLibraryBookId] = useState<string | null>(null);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [libraryBooksError, setLibraryBooksError] = useState<string | null>(null);
  const [bookArticles, setBookArticles] = useState<ClassifiedBookArticles>(
    emptyClassifiedBookArticles,
  );
  const [bookArticlesError, setBookArticlesError] = useState<string | null>(null);
  const profile = request.profiles;
  const profileId = profile?.id;
  const topBooks = libraryBooks.filter(
    (libraryBook): libraryBook is TopBook => libraryBook.top_shelf_position !== null,
  );
  const profileBookBrowseList = useMemo(
    () =>
      profile
        ? buildProfileBookBrowseList({
            activeBook: request.books,
            libraryBooks,
            userId: profile.id,
          })
        : libraryBooks,
    [libraryBooks, profile, request.books],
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
    if (!profileId) {
      return;
    }

    let isMounted = true;
    const targetProfileId = profileId;

    async function refreshProfileBooks() {
      setLibraryBooksError(null);
      setBookArticlesError(null);

      const {
        articles,
        articlesErrorMessage,
        libraryBooks: nextLibraryBooks,
        libraryBooksErrorMessage,
      } = await loadProfileBookContent(targetProfileId);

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
  }, [profileId]);

  if (!profile) {
    return null;
  }

  async function acceptRequest() {
    if (!supabase) {
      return;
    }

    setIsAcceptingRequest(true);
    setRequestError(null);

    const { errorMessage } = await acceptConnectionRequest(request);

    setIsAcceptingRequest(false);

    if (errorMessage) {
      setRequestError(errorMessage);
      return;
    }

    onAccepted();
  }

  async function rejectRequest() {
    if (!supabase) {
      return;
    }

    setIsRejectingRequest(true);
    setRequestError(null);

    const { errorMessage } = await rejectConnectionRequest({ currentUserId, request });

    setIsRejectingRequest(false);

    if (errorMessage) {
      setRequestError(errorMessage);
      return;
    }

    onRejected();
  }

  return (
    <ScrollView
      contentContainerStyle={styles.insetScrollContentWithTopSpacing}
      style={styles.shellBody}>
      <View style={styles.profileHero}>
        {profile?.photo_url ? (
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

      <View style={styles.activeBookCard}>
        <Text style={styles.cardLabel}>Connection request context</Text>
        <Text style={styles.cardTitle}>{request.books?.title ?? 'Shared book'}</Text>
        <Text style={styles.cardMeta}>{request.books?.author ?? 'Unknown author'}</Text>
      </View>

      {request.intro_message ? (
        <View style={styles.readerActiveBookNoteBox}>
          <Text style={styles.readerActiveBookNoteText}>{request.intro_message}</Text>
        </View>
      ) : null}

      {requestError ? <Text style={styles.errorText}>{requestError}</Text> : null}

      <View style={styles.actions}>
        <Pressable
          disabled={isAcceptingRequest || isRejectingRequest}
          onPress={acceptRequest}
          style={[styles.button, (isAcceptingRequest || isRejectingRequest) && styles.disabled]}>
          <View style={styles.buttonContent}>
            {isAcceptingRequest ? <ActivityIndicator color="#ffffff" size="small" /> : null}
            <Text style={styles.buttonText}>Accept</Text>
          </View>
        </Pressable>
        <Pressable
          disabled={isAcceptingRequest || isRejectingRequest}
          onPress={rejectRequest}
          style={[
            styles.secondaryButton,
            styles.requestRejectButton,
            (isAcceptingRequest || isRejectingRequest) && styles.disabled,
          ]}>
          <View style={styles.buttonContent}>
            {isRejectingRequest ? (
              <ActivityIndicator color={styles.requestRejectButtonText.color} size="small" />
            ) : null}
            <Text style={styles.requestRejectButtonText}>Reject</Text>
          </View>
        </Pressable>
      </View>

      {topBooks.length > 0 ? (
        <TopBooksCard
          onBookPress={(libraryBook) => setSelectedLibraryBookId(libraryBook.book_id)}
          topBooks={topBooks}
        />
      ) : null}
      {bookArticles.top.length > 0 ? (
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
      {bookArticles.library.length > 0 ? (
        <BookArticlesCard
          articles={bookArticles.library}
          emptyText="No library articles"
          onArticlePress={onOpenArticle}
          title="Library Articles"
        />
      ) : null}
      {libraryBooksError ? <Text style={styles.errorText}>{libraryBooksError}</Text> : null}
      {bookArticlesError ? <Text style={styles.errorText}>{bookArticlesError}</Text> : null}

      {profile ? (
        <ProfilePhotoPreviewModal
          onClose={() => setIsProfilePhotoPreviewVisible(false)}
          profile={profile}
          visible={isProfilePhotoPreviewVisible}
        />
      ) : null}

      {selectedLibraryBookId && profile ? (
        <ProfileLibraryBookModal
          articlesByBookId={articlesByBookId}
          featuredBookLabel="Connection request context"
          initialBookId={selectedLibraryBookId}
          libraryBooks={profileBookBrowseList}
          libraryTitle={`${profile.display_name}'s Library`}
          nowReadingBookId={request.books?.id ?? null}
          onClose={() => setSelectedLibraryBookId(null)}
          onOpenArticle={onOpenArticle}
          visible={Boolean(selectedLibraryBookId)}
        />
      ) : null}
    </ScrollView>
  );
}
