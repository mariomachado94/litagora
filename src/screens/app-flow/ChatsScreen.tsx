import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from '@react-navigation/native';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { ProfileAvatar } from '@/src/components/ProfileAvatar';
import {
  createChatMediaSignedUrl,
  deleteChatMedia,
  LocalChatMedia,
  pickChatMedia,
  uploadChatMedia,
} from '@/src/lib/chatMedia';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ChatListMatch, ChatListRow, Match, Message } from '@/src/types/domain';

type SwipeableControls = {
  close: () => void;
};

const messageSelectFields = [
  'id',
  'match_id',
  'sender_id',
  'message_type',
  'body',
  'media_path',
  'media_mime_type',
  'media_size_bytes',
  'media_width',
  'media_height',
  'created_at',
].join(', ');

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
    latest_message_type: row.latest_message_type,
    latest_message_body: row.latest_message_body,
    latest_message_media_path: row.latest_message_media_path,
    latest_message_media_mime_type: row.latest_message_media_mime_type,
    latest_message_created_at: row.latest_message_created_at,
    unread_count: row.unread_count,
    userA: {
      id: row.user_a_id,
      display_name: row.user_a_display_name,
      email: row.user_a_email,
      age: row.user_a_age,
      bio: row.user_a_bio,
      photo_url: row.user_a_photo_url,
    },
    userB: {
      id: row.user_b_id,
      display_name: row.user_b_display_name,
      email: row.user_b_email,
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
  if (!match.latest_message_id) {
    return `Matched on ${match.books?.title ?? 'a shared book'}`;
  }

  const prefix = match.latest_message_sender_id === currentUserId ? 'You: ' : '';
  const normalizedBody = match.latest_message_body?.trim();

  if (normalizedBody) {
    return `${prefix}${normalizedBody}`;
  }

  if (match.latest_message_type === 'gif') {
    return `${prefix}GIF`;
  }

  if (match.latest_message_type === 'image') {
    return `${prefix}Photo`;
  }

  return `${prefix}Message`;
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
            Accepted connection requests become matches, and matches open chats here.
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

async function resolveMessageMediaUrl(message: Message): Promise<Message> {
  if (!message.media_path) {
    return message;
  }

  const mediaUrl = await createChatMediaSignedUrl(message.media_path);
  return { ...message, media_url: mediaUrl };
}

async function resolveMessagesMediaUrls(messages: Message[]) {
  return Promise.all(messages.map(resolveMessageMediaUrl));
}

function replaceMessage(currentMessages: Message[], nextMessage: Message) {
  return currentMessages.map((message) =>
    message.id === nextMessage.id ? { ...message, ...nextMessage } : message,
  );
}

function messageImageAspectRatio(message: Message) {
  if (message.media_width && message.media_height) {
    return Math.min(1.4, Math.max(0.72, message.media_width / message.media_height));
  }

  return 1;
}

export function ChatThreadScreen({ currentUserId, match, onReadStateChange }: ChatThreadScreenProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageBody, setMessageBody] = useState('');
  const [selectedMedia, setSelectedMedia] = useState<LocalChatMedia | null>(null);
  const [viewingMediaMessage, setViewingMediaMessage] = useState<Message | null>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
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
        .select(messageSelectFields)
        .eq('match_id', match.id)
        .order('created_at', { ascending: true });

      if (!isMounted) {
        return;
      }

      if (error) {
        setMessageError(error.message);
      } else {
        const loadedMessages = (data ?? []) as unknown as Message[];

        setMessages(loadedMessages);
        shouldScrollToBottomRef.current = loadedMessages.length > 0;
        void markCurrentMatchRead(loadedMessages[loadedMessages.length - 1]?.created_at ?? null);

        void resolveMessagesMediaUrls(loadedMessages).then((resolvedMessages) => {
          if (!isMounted) {
            return;
          }

          setMessages((currentMessages) =>
            resolvedMessages.reduce(replaceMessage, currentMessages),
          );
        });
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

          void resolveMessageMediaUrl(nextMessage).then((resolvedMessage) => {
            setMessages((currentMessages) => appendMessageOnce(currentMessages, resolvedMessage));
            shouldScrollToBottomRef.current = true;
          });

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

  async function chooseMedia() {
    if (isSendingMessage) {
      return;
    }

    const result = await pickChatMedia();

    if (result.errorMessage) {
      setMessageError(result.errorMessage);
      return;
    }

    if (!result.media) {
      return;
    }

    setSelectedMedia(result.media);
    setMessageError(null);
  }

  async function sendMessage() {
    if (!supabase) {
      return;
    }

    const normalizedBody = messageBody.trim();

    if (!normalizedBody && !selectedMedia) {
      setMessageError('Write a message or choose a photo first.');
      return;
    }

    setIsSendingMessage(true);
    setMessageError(null);

    let uploadedMediaPath: string | null = null;

    if (selectedMedia) {
      const uploadResult = await uploadChatMedia({
        matchId: match.id,
        media: selectedMedia,
        userId: currentUserId,
      });

      if (uploadResult.errorMessage || !uploadResult.path) {
        setIsSendingMessage(false);
        setMessageError(uploadResult.errorMessage ?? 'Could not upload selected media.');
        return;
      }

      uploadedMediaPath = uploadResult.path;
    }

    const insertPayload: Record<string, unknown> = selectedMedia
      ? {
          match_id: match.id,
          sender_id: currentUserId,
          message_type: selectedMedia.type,
          body: normalizedBody || null,
          media_path: uploadedMediaPath,
          media_mime_type: selectedMedia.mimeType,
          media_size_bytes: selectedMedia.sizeBytes,
          media_width: selectedMedia.width,
          media_height: selectedMedia.height,
        }
      : {
          match_id: match.id,
          sender_id: currentUserId,
          message_type: 'text' as const,
          body: normalizedBody,
        };

    const { data, error } = await supabase
      .from('messages')
      .insert(insertPayload)
      .select(messageSelectFields)
      .single();

    setIsSendingMessage(false);

    if (error) {
      if (uploadedMediaPath) {
        void deleteChatMedia(uploadedMediaPath);
      }

      setMessageError(error.message);
      return;
    }

    const nextMessage = await resolveMessageMediaUrl(data as unknown as Message);
    setMessages((currentMessages) => appendMessageOnce(currentMessages, nextMessage));
    shouldScrollToBottomRef.current = true;
    setMessageBody('');
    setSelectedMedia(null);
  }

  function renderComposer() {
    const canSend = !isSendingMessage && Boolean(messageBody.trim() || selectedMedia);

    return (
      <View style={styles.chatComposerShell}>
        {selectedMedia ? (
          <View style={styles.selectedChatMediaPreview}>
            <Image
              contentFit="cover"
              source={{ uri: selectedMedia.uri }}
              style={styles.selectedChatMediaImage}
            />
            <Pressable
              disabled={isSendingMessage}
              onPress={() => setSelectedMedia(null)}
              style={styles.selectedChatMediaRemoveButton}>
              <Ionicons color={palette.mutedInk} name="close" size={18} />
            </Pressable>
          </View>
        ) : null}
        <View style={styles.chatComposer}>
          <Pressable
            disabled={isSendingMessage}
            onPress={chooseMedia}
            style={[styles.composerIconButton, isSendingMessage && styles.composerButtonDisabled]}>
            <Ionicons color={palette.accentDark} name="image-outline" size={21} />
          </Pressable>
          <TextInput
            blurOnSubmit={false}
            multiline
            onChangeText={(value) => {
              setMessageBody(value);
              setMessageError(null);
            }}
            placeholder={selectedMedia ? 'Add a caption' : 'Write a message'}
            placeholderTextColor={palette.mutedInk}
            style={[styles.input, styles.composerInput]}
            value={messageBody}
          />
          <Pressable
            disabled={!canSend}
            onPress={sendMessage}
            style={[styles.composerButton, !canSend && styles.composerButtonDisabled]}>
            {isSendingMessage ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Ionicons color="#ffffff" name="arrow-up" size={20} />
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  function renderMediaViewer() {
    const mediaUrl = viewingMediaMessage?.media_url;

    return (
      <Modal
        animationType="fade"
        onRequestClose={() => setViewingMediaMessage(null)}
        transparent
        visible={Boolean(mediaUrl)}>
        <View style={styles.mediaViewerOverlay}>
          <Pressable
            accessibilityLabel="Close image"
            onPress={() => setViewingMediaMessage(null)}
            style={styles.mediaViewerCloseButton}>
            <Ionicons color="#ffffff" name="close" size={26} />
          </Pressable>
          {mediaUrl ? (
            <Image
              cachePolicy="memory-disk"
              contentFit="contain"
              source={{ uri: mediaUrl }}
              style={styles.mediaViewerImage}
            />
          ) : null}
        </View>
      </Modal>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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
          const hasMedia = message.message_type === 'image' || message.message_type === 'gif';

          return (
            <View
              key={message.id}
              style={[
                styles.messageBubble,
                hasMedia ? styles.mediaMessageBubble : null,
                isMine ? styles.myMessage : styles.theirMessage,
              ]}>
              {hasMedia ? (
                message.media_url ? (
                  <Pressable
                    onPress={() => setViewingMediaMessage(message)}
                    style={[
                      styles.messageMediaFrame,
                      { aspectRatio: messageImageAspectRatio(message) },
                    ]}>
                    <Image
                      cachePolicy="memory-disk"
                      contentFit="cover"
                      source={{ uri: message.media_url }}
                      style={styles.messageMediaImage}
                      transition={120}
                    />
                  </Pressable>
                ) : (
                  <View
                    style={[
                      styles.messageMediaPlaceholder,
                      { aspectRatio: messageImageAspectRatio(message) },
                    ]}>
                    <Ionicons
                      color={isMine ? '#ffffff' : palette.mutedInk}
                      name="image-outline"
                      size={24}
                    />
                  </View>
                )
              ) : null}
              {message.body ? (
                <Text
                  style={[
                    styles.messageText,
                    hasMedia ? styles.mediaMessageText : null,
                    isMine && styles.myMessageText,
                  ]}>
                  {message.body}
                </Text>
              ) : null}
            </View>
          );
        })}
      </ScrollView>

      {messageError ? <Text style={styles.composerErrorText}>{messageError}</Text> : null}
      {renderComposer()}
      {renderMediaViewer()}
    </KeyboardAvoidingView>
  );
}
