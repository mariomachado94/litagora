import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ConnectionRequest, ConnectionRequestRow } from '@/src/types/domain';

type RequestsScreenProps = {
  currentUserId: string;
  onPendingCountChange?: (count: number) => void;
};

export function RequestsScreen({ currentUserId, onPendingCountChange }: RequestsScreenProps) {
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
        onPendingCountChange?.(normalizedRequests.length);
      }

      setIsLoadingRequests(false);
    }

    loadRequests();

    return () => {
      isMounted = false;
    };
  }, [currentUserId, onPendingCountChange]);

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

    setRequests((currentRequests) => {
      const nextRequests = currentRequests.filter((currentRequest) => currentRequest.id !== request.id);
      onPendingCountChange?.(nextRequests.length);
      return nextRequests;
    });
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
        <View style={styles.unifiedList}>
          {requests.map((request) => (
            <View
              key={request.id}
              style={[styles.requestCard, styles.unifiedRequestCard, styles.unifiedListRow]}>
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

type RequestProfileDetailScreenProps = {
  acceptingRequestId: string | null;
  onAcceptRequest: (request: ConnectionRequest) => void;
  onBack: () => void;
  request: ConnectionRequest;
  requestError: string | null;
};

function RequestProfileDetailScreen({
  acceptingRequestId,
  onAcceptRequest,
  onBack,
  request,
  requestError,
}: RequestProfileDetailScreenProps) {
  const profile = request.profiles;

  if (!profile) {
    return null;
  }

  return (
    <View style={styles.insetContent}>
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
