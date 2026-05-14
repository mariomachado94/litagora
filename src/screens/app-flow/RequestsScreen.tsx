import { useIsFocused } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { TopBooksCard } from '@/src/components/TopBooksCard';
import { loadTopBooks } from '@/src/lib/topBooks';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ConnectionRequest, ConnectionRequestRow, TopBook } from '@/src/types/domain';

type RequestsScreenProps = {
  currentUserId: string;
  onOpenRequest: (request: ConnectionRequest) => void;
  onPendingCountChange?: (count: number) => void;
};

async function acceptConnectionRequest({
  currentUserId,
  request,
}: {
  currentUserId: string;
  request: ConnectionRequest;
}) {
  if (!supabase) {
    return { errorMessage: null };
  }

  const { error: requestUpdateError } = await supabase
    .from('connection_requests')
    .update({
      status: 'accepted',
      responded_at: new Date().toISOString(),
    })
    .eq('id', request.id);

  if (requestUpdateError) {
    return { errorMessage: requestUpdateError.message };
  }

  const { error: matchInsertError } = await supabase.from('matches').insert({
    user_a_id: request.from_user_id,
    user_b_id: currentUserId,
    origin_book_id: request.anchor_book_id,
  });

  return { errorMessage: matchInsertError?.message ?? null };
}

export function RequestsScreen({
  currentUserId,
  onOpenRequest,
  onPendingCountChange,
}: RequestsScreenProps) {
  const [requests, setRequests] = useState<ConnectionRequest[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(true);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [acceptingRequestId, setAcceptingRequestId] = useState<string | null>(null);
  const [acceptStatus, setAcceptStatus] = useState<string | null>(null);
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
        onPendingCountChange?.(normalizedRequests.length);
      }

      setIsLoadingRequests(false);
    }

    loadRequests();

    return () => {
      isMounted = false;
    };
  }, [currentUserId, isFocused, onPendingCountChange]);

  async function acceptRequest(request: ConnectionRequest) {
    if (!supabase) {
      return;
    }

    setAcceptingRequestId(request.id);
    setAcceptStatus(null);
    setRequestError(null);

    const { errorMessage } = await acceptConnectionRequest({ currentUserId, request });

    setAcceptingRequestId(null);

    if (errorMessage) {
      setRequestError(errorMessage);
      return;
    }

    setRequests((currentRequests) => {
      const nextRequests = currentRequests.filter((currentRequest) => currentRequest.id !== request.id);
      onPendingCountChange?.(nextRequests.length);
      return nextRequests;
    });
    setAcceptStatus('Matched. Chat comes next.');
  }

  return (
    <View style={styles.insetContentWithTopSpacing}>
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
                onPress={() => onOpenRequest(request)}
                style={styles.requestProfileRow}>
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

type RequestDetailScreenProps = {
  currentUserId: string;
  onAccepted: () => void;
  request: ConnectionRequest;
};

export function RequestDetailScreen({
  currentUserId,
  onAccepted,
  request,
}: RequestDetailScreenProps) {
  const [isAcceptingRequest, setIsAcceptingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [topBooks, setTopBooks] = useState<TopBook[]>([]);
  const [topBooksError, setTopBooksError] = useState<string | null>(null);
  const profile = request.profiles;
  const profileId = profile?.id;

  useEffect(() => {
    if (!profileId) {
      return;
    }

    let isMounted = true;
    const targetProfileId = profileId;

    async function refreshTopBooks() {
      setTopBooksError(null);

      const { topBooks: nextTopBooks, errorMessage } = await loadTopBooks(targetProfileId);

      if (!isMounted) {
        return;
      }

      if (errorMessage) {
        setTopBooksError(errorMessage);
      } else {
        setTopBooks(nextTopBooks);
      }
    }

    refreshTopBooks();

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

    const { errorMessage } = await acceptConnectionRequest({ currentUserId, request });

    setIsAcceptingRequest(false);

    if (errorMessage) {
      setRequestError(errorMessage);
      return;
    }

    onAccepted();
  }

  return (
    <View style={styles.insetContentWithTopSpacing}>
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

      <TopBooksCard topBooks={topBooks} />
      {topBooksError ? <Text style={styles.errorText}>{topBooksError}</Text> : null}

      {requestError ? <Text style={styles.errorText}>{requestError}</Text> : null}

      <Pressable
        disabled={isAcceptingRequest}
        onPress={acceptRequest}
        style={[styles.button, isAcceptingRequest && styles.disabled]}>
        <View style={styles.buttonContent}>
          {isAcceptingRequest ? <ActivityIndicator color="#ffffff" size="small" /> : null}
          <Text style={styles.buttonText}>Accept request</Text>
        </View>
      </Pressable>
    </View>
  );
}
