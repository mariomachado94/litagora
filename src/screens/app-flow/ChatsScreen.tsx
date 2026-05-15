import Ionicons from '@expo/vector-icons/Ionicons';
import { useHeaderHeight } from '@react-navigation/elements';
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ProfileAvatar } from '@/src/components/ProfileAvatar';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { Match, MatchRow, Message } from '@/src/types/domain';

type ChatsScreenProps = {
  currentUserId: string;
  onOpenMatch: (match: Match) => void;
};

export function ChatsScreen({ currentUserId, onOpenMatch }: ChatsScreenProps) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [isLoadingMatches, setIsLoadingMatches] = useState(true);
  const [matchError, setMatchError] = useState<string | null>(null);
  const isFocused = useIsFocused();
  const loadSequenceRef = useRef(0);
  const hasVisibleMatchesRef = useRef(false);

  // Ignore stale loads from rapid tab switches while preserving visible rows during refetch.
  useEffect(() => {
    hasVisibleMatchesRef.current = matches.length > 0;
  }, [matches.length]);

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    const loadSequence = loadSequenceRef.current + 1;
    loadSequenceRef.current = loadSequence;

    async function loadMatches() {
      if (!supabase) {
        return;
      }

      setIsLoadingMatches(!hasVisibleMatchesRef.current);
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
            bio,
            photo_url
          ),
          userB:user_b_id (
            id,
            display_name,
            age,
            bio,
            photo_url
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

      if (loadSequenceRef.current !== loadSequence) {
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
        hasVisibleMatchesRef.current = normalizedMatches.length > 0;
      }

      setIsLoadingMatches(false);
    }

    loadMatches();

    return () => {
      loadSequenceRef.current += 1;
    };
  }, [currentUserId, isFocused]);

  return (
    <View style={styles.appContent}>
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
        <View style={styles.unifiedList}>
          {matches.map((match) => {
            const otherProfile = match.user_a_id === currentUserId ? match.userB : match.userA;

            return (
              <Pressable
                key={match.id}
                onPress={() => onOpenMatch(match)}
                style={[styles.readerCard, styles.unifiedReaderCard, styles.unifiedListRow]}>
                <ProfileAvatar profile={otherProfile} />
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

type ChatThreadScreenProps = {
  currentUserId: string;
  match: Match;
};

export function ChatThreadScreen({ currentUserId, match }: ChatThreadScreenProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageBody, setMessageBody] = useState('');
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const headerHeight = useHeaderHeight();
  const messagesScrollRef = useRef<ScrollView>(null);
  const shouldScrollToBottomRef = useRef(false);

  function scrollToBottomAfterRender() {
    if (!shouldScrollToBottomRef.current) {
      return;
    }

    requestAnimationFrame(() => {
      messagesScrollRef.current?.scrollToEnd({ animated: false });
      shouldScrollToBottomRef.current = false;
    });
  }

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
