import Ionicons from '@expo/vector-icons/Ionicons';
import { useHeaderHeight } from '@react-navigation/elements';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { ProfileAvatar } from '@/src/components/ProfileAvatar';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ChatListMatch, ChatListRow, Match, Message } from '@/src/types/domain';

type SwipeableControls = {
  close: () => void;
};

type ChatsScreenProps = {
  currentUserId: string;
  onUnreadCountChange: (count: number) => void;
  onOpenMatch: (match: ChatListMatch) => void;
  refreshKey: number;
};

export function toChatMatch(row: ChatListRow): ChatListMatch {
  return {
    id: row.id,
    user_a_id: row.user_a_id,
    user_b_id: row.user_b_id,
    origin_book_id: row.origin_book_id,
    created_at: row.created_at,
    latest_activity_at: row.latest_activity_at,
    latest_message_id: row.latest_message_id,
    latest_message_sender_id: row.latest_message_sender_id,
    latest_message_body: row.latest_message_body,
    latest_message_created_at: row.latest_message_created_at,
    unread_count: row.unread_count,
    userA: {
      id: row.user_a_id,
      display_name: row.user_a_display_name,
      age: row.user_a_age,
      bio: row.user_a_bio,
      photo_url: row.user_a_photo_url,
    },
    userB: {
      id: row.user_b_id,
      display_name: row.user_b_display_name,
      age: row.user_b_age,
      bio: row.user_b_bio,
      photo_url: row.user_b_photo_url,
    },
    books:
      row.origin_book_id && row.book_external_source && row.book_external_id && row.book_title
        ? {
            id: row.origin_book_id,
            external_source: row.book_external_source,
            external_id: row.book_external_id,
            title: row.book_title,
            author: row.book_author,
            cover_url: row.book_cover_url,
          }
        : null,
  };
}

function formatLatestMessagePreview(match: ChatListMatch, currentUserId: string) {
  if (!match.latest_message_body) {
    return `Matched on ${match.books?.title ?? 'a shared book'}`;
  }

  const prefix = match.latest_message_sender_id === currentUserId ? 'You: ' : '';
  return `${prefix}${match.latest_message_body}`;
}

function sumUnreadMatches(matches: ChatListMatch[]) {
  return matches.reduce((total, match) => total + (match.unread_count ?? 0), 0);
}

export function ChatsScreen({
  currentUserId,
  onUnreadCountChange,
  onOpenMatch,
  refreshKey,
}: ChatsScreenProps) {
  const [matches, setMatches] = useState<ChatListMatch[]>([]);
  const [isLoadingMatches, setIsLoadingMatches] = useState(true);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [removingMatchIds, setRemovingMatchIds] = useState<string[]>([]);
  const isFocused = useIsFocused();
  const loadSequenceRef = useRef(0);
  const hasVisibleMatchesRef = useRef(false);

  // Ignore stale loads from rapid tab switches while preserving visible rows during refetch.
  useEffect(() => {
    hasVisibleMatchesRef.current = matches.length > 0;
  }, [matches.length]);

  const loadMatches = useCallback(async () => {
    if (!supabase) {
      return;
    }

    const shouldShowStatus = isFocused;
    const loadSequence = loadSequenceRef.current + 1;
    loadSequenceRef.current = loadSequence;

    if (shouldShowStatus) {
      setIsLoadingMatches(!hasVisibleMatchesRef.current);
      setMatchError(null);
    }

    const { data, error } = await supabase.rpc('list_user_chats');

    if (loadSequenceRef.current !== loadSequence) {
      return;
    }

    if (error) {
      if (shouldShowStatus) {
        setMatchError(error.message);
      }
    } else {
      const normalizedMatches = ((data ?? []) as ChatListRow[]).map(toChatMatch);
      const unreadCount = sumUnreadMatches(normalizedMatches);

      setMatches(normalizedMatches);
      onUnreadCountChange(unreadCount);
      hasVisibleMatchesRef.current = normalizedMatches.length > 0;
    }

    if (shouldShowStatus) {
      setIsLoadingMatches(false);
    }
  }, [isFocused, onUnreadCountChange]);

  const openMatch = useCallback(
    (match: ChatListMatch) => {
      if (match.unread_count > 0) {
        const nextUnreadCount = Math.max(
          0,
          matches.reduce((total, currentMatch) => total + currentMatch.unread_count, 0) -
            match.unread_count,
        );

        setMatches((currentMatches) =>
          currentMatches.map((currentMatch) =>
            currentMatch.id === match.id ? { ...currentMatch, unread_count: 0 } : currentMatch,
          ),
        );
        onUnreadCountChange(nextUnreadCount);
      }

      onOpenMatch({ ...match, unread_count: 0 });
    },
    [matches, onOpenMatch, onUnreadCountChange],
  );

  const removeMatch = useCallback(
    async (match: ChatListMatch) => {
      if (!supabase || removingMatchIds.includes(match.id)) {
        return;
      }

      setRemovingMatchIds((currentIds) => [...currentIds, match.id]);
      setMatchError(null);
      loadSequenceRef.current += 1;

      const { error } = await supabase.rpc('remove_match', {
        p_match_id: match.id,
      });

      setRemovingMatchIds((currentIds) => currentIds.filter((matchId) => matchId !== match.id));

      if (error) {
        setMatchError(error.message);
        return;
      }

      setMatches((currentMatches) => {
        const nextMatches = currentMatches.filter((currentMatch) => currentMatch.id !== match.id);
        onUnreadCountChange(sumUnreadMatches(nextMatches));
        hasVisibleMatchesRef.current = nextMatches.length > 0;
        return nextMatches;
      });
    },
    [onUnreadCountChange, removingMatchIds],
  );

  const confirmRemoveMatch = useCallback(
    (match: ChatListMatch) => {
      const otherProfile = match.user_a_id === currentUserId ? match.userB : match.userA;
      const displayName = otherProfile?.display_name ?? 'this reader';

      Alert.alert(
        'Remove connection?',
        `This removes your connection with ${displayName} and deletes the chat history for both of you.`,
        [
          { style: 'cancel', text: 'Cancel' },
          {
            onPress: () => {
              void removeMatch(match);
            },
            style: 'destructive',
            text: 'Remove',
          },
        ],
      );
    },
    [currentUserId, removeMatch],
  );

  useEffect(() => {
    void loadMatches();

    return () => {
      loadSequenceRef.current += 1;
    };
  }, [currentUserId, isFocused, loadMatches, refreshKey]);

  return (
    <View style={[styles.appContent, styles.shellBody]}>
      {isLoadingMatches && matches.length === 0 ? (
        <View style={[styles.centeredPanel, styles.statusInset, styles.chatEmptyState]}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading chats</Text>
        </View>
      ) : null}

      {matchError ? <Text style={[styles.errorText, styles.statusInset]}>{matchError}</Text> : null}

      {!isLoadingMatches && !matchError && matches.length === 0 ? (
        <View style={[styles.emptyPanel, styles.statusInset, styles.chatEmptyState]}>
          <Text style={styles.emptyTitle}>No chats yet.</Text>
          <Text style={styles.emptyStateText}>
            Accepted requests become matches, and matches open chats here.
          </Text>
        </View>
      ) : null}

      {!isLoadingMatches && matches.length > 0 ? (
        <ScrollView
          contentContainerStyle={styles.unifiedList}
          keyboardShouldPersistTaps="handled"
          style={styles.shellBody}>
          {matches.map((match) => {
            const otherProfile = match.user_a_id === currentUserId ? match.userB : match.userA;
            const isRemovingMatch = removingMatchIds.includes(match.id);
            const renderRemoveAction = (
              _progress: unknown,
              _translation: unknown,
              swipeable: SwipeableControls,
            ) => (
              <View style={styles.chatRemoveAction}>
                <Pressable
                  disabled={isRemovingMatch}
                  onPress={() => {
                    swipeable.close();
                    confirmRemoveMatch(match);
                  }}
                  style={({ pressed }) => [
                    styles.chatRemoveButton,
                    pressed ? styles.chatRemoveButtonPressed : null,
                    isRemovingMatch ? styles.disabled : null,
                  ]}>
                  <Text style={styles.chatRemoveButtonText}>
                    {isRemovingMatch ? 'Removing' : 'Remove Connection'}
                  </Text>
                </Pressable>
              </View>
            );

            return (
              <ReanimatedSwipeable
                key={match.id}
                overshootRight={false}
                renderRightActions={renderRemoveAction}>
                <Pressable
                  disabled={isRemovingMatch}
                  onPress={() => openMatch(match)}
                  style={[styles.readerCard, styles.unifiedReaderCard, styles.unifiedListRow]}>
                  <ProfileAvatar profile={otherProfile} />
                  <View style={styles.readerCardBody}>
                    <View style={styles.chatListRowHeader}>
                      <Text
                        numberOfLines={1}
                        style={[styles.readerName, styles.chatListReaderName]}>
                        {otherProfile?.display_name ?? 'Unknown reader'}
                      </Text>
                      {(match.unread_count ?? 0) > 0 ? (
                        <View style={styles.chatUnreadBadge}>
                          <Text style={styles.chatUnreadBadgeText}>
                            {(match.unread_count ?? 0) > 9 ? '9+' : match.unread_count}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text numberOfLines={1} style={styles.readerBio}>
                      {formatLatestMessagePreview(match, currentUserId)}
                    </Text>
                  </View>
                </Pressable>
              </ReanimatedSwipeable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

type ChatThreadScreenProps = {
  currentUserId: string;
  match: Match;
  onReadStateChange: () => void;
};

function appendMessageOnce(currentMessages: Message[], nextMessage: Message) {
  if (currentMessages.some((message) => message.id === nextMessage.id)) {
    return currentMessages;
  }

  return [...currentMessages, nextMessage].sort((firstMessage, secondMessage) =>
    firstMessage.created_at.localeCompare(secondMessage.created_at),
  );
}

export function ChatThreadScreen({ currentUserId, match, onReadStateChange }: ChatThreadScreenProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageBody, setMessageBody] = useState('');
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const headerHeight = useHeaderHeight();
  const messagesScrollRef = useRef<ScrollView>(null);
  const shouldScrollToBottomRef = useRef(false);

  const scrollToBottom = useCallback((animated = false) => {
    requestAnimationFrame(() => {
      messagesScrollRef.current?.scrollToEnd({ animated });
    });
  }, []);

  function scrollToBottomAfterRender() {
    if (!shouldScrollToBottomRef.current) {
      return;
    }

    scrollToBottom(false);
    shouldScrollToBottomRef.current = false;
  }

  const markCurrentMatchRead = useCallback(async (readThrough: string | null) => {
    if (!supabase || !readThrough) {
      return;
    }

    const { error } = await supabase.rpc('mark_match_read_through', {
      p_match_id: match.id,
      p_read_through: readThrough,
    });

    if (!error) {
      onReadStateChange();
    }
  }, [match.id, onReadStateChange]);

  useEffect(() => {
    let isMounted = true;

    async function loadMessages() {
      if (!supabase) {
        return;
      }

      setIsLoadingMessages(true);
      setMessageError(null);
      shouldScrollToBottomRef.current = false;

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
        const loadedMessages = (data ?? []) as Message[];
        setMessages(loadedMessages);
        shouldScrollToBottomRef.current = loadedMessages.length > 0;
        void markCurrentMatchRead(loadedMessages[loadedMessages.length - 1]?.created_at ?? null);
      }

      setIsLoadingMessages(false);
    }

    loadMessages();

    return () => {
      isMounted = false;
    };
  }, [markCurrentMatchRead, match.id]);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    const supabaseClient = supabase;
    const channel = supabaseClient
      .channel(`chat-thread:${match.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${match.id}` },
        (payload) => {
          const nextMessage = payload.new as Message;

          setMessages((currentMessages) => appendMessageOnce(currentMessages, nextMessage));
          shouldScrollToBottomRef.current = true;

          if (nextMessage.sender_id !== currentUserId) {
            void markCurrentMatchRead(nextMessage.created_at);
          }
        },
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(channel);
    };
  }, [currentUserId, markCurrentMatchRead, match.id]);

  useEffect(() => {
    const keyboardShowEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const keyboardListener = Keyboard.addListener(keyboardShowEvent, () => {
      shouldScrollToBottomRef.current = true;
      scrollToBottom(true);
    });

    return () => {
      keyboardListener.remove();
    };
  }, [scrollToBottom]);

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

    setMessages((currentMessages) => appendMessageOnce(currentMessages, data as Message));
    shouldScrollToBottomRef.current = true;
    setMessageBody('');
  }

  function renderComposer() {
    return (
      <View style={styles.chatComposer}>
        <TextInput
          blurOnSubmit={false}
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
          style={[styles.composerButton, isSendingMessage && styles.composerButtonDisabled]}>
          {isSendingMessage ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Ionicons color="#ffffff" name="arrow-up" size={20} />
          )}
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={headerHeight}
      style={styles.shellBody}>
      <ScrollView
        contentContainerStyle={styles.messagesListContent}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToBottomAfterRender}
        onLayout={scrollToBottomAfterRender}
        ref={messagesScrollRef}
        style={styles.shellBody}>
        {messages.length === 0 ? (
          isLoadingMessages ? (
            <View style={styles.centeredPanel}>
              <ActivityIndicator color={palette.accent} />
              <Text style={styles.mutedText}>Loading messages</Text>
            </View>
          ) : (
            <View style={styles.emptyPanel}>
              <Text style={styles.emptyTitle}>No messages yet.</Text>
              <Text style={styles.emptyStateText}>Start the conversation.</Text>
            </View>
          )
        ) : null}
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
      </ScrollView>

      {messageError ? <Text style={styles.composerErrorText}>{messageError}</Text> : null}
      {renderComposer()}
    </KeyboardAvoidingView>
  );
}
