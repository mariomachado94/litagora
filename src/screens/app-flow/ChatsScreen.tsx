import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  InputAccessoryView,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
            bio
          ),
          userB:user_b_id (
            id,
            display_name,
            age,
            bio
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
        <View style={[styles.centeredPanel, styles.statusInset]}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading chats</Text>
        </View>
      ) : null}

      {matchError ? <Text style={[styles.errorText, styles.statusInset]}>{matchError}</Text> : null}

      {!isLoadingMatches && !matchError && matches.length === 0 ? (
        <View style={[styles.emptyPanel, styles.statusInset]}>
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
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarText}>
                    {otherProfile?.display_name.slice(0, 1).toUpperCase() ?? '?'}
                  </Text>
                </View>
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
  const scrollViewRef = useRef<ScrollView | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    });
  }, [messages]);

  useEffect(() => {
    let isMounted = true;

    async function loadMessages() {
      if (!supabase) {
        return;
      }

      setIsLoadingMessages(true);
      setMessageError(null);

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
        setMessages((data ?? []) as Message[]);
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
    setMessageBody('');
    Keyboard.dismiss();
  }

  function renderComposer() {
    return (
      <View
        style={[
          styles.chatComposer,
          Platform.OS === 'ios' && {
            paddingBottom: Math.max(insets.bottom, 8),
          },
        ]}>
        <TextInput
          blurOnSubmit={false}
          enterKeyHint="send"
          multiline
          onChangeText={(value) => {
            setMessageBody(value);
            setMessageError(null);
          }}
          onSubmitEditing={sendMessage}
          placeholder="Write a message"
          placeholderTextColor={palette.mutedInk}
          returnKeyType="send"
          style={[styles.input, styles.composerInput]}
          submitBehavior="submit"
          value={messageBody}
        />
        <Pressable
          disabled={isSendingMessage}
          onPress={sendMessage}
          style={[styles.composerButton, isSendingMessage && styles.composerButtonDisabled]}>
          {isSendingMessage ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Ionicons color="#ffffff" name="arrow-up" size={22} />
          )}
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'android' ? 'height' : undefined}
      keyboardVerticalOffset={Platform.OS === 'android' ? 0 : insets.top}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.insetContent,
          styles.messagesScrollContent,
          styles.messagesScrollContentWithTopSpacing,
          Platform.OS === 'ios' && {
            paddingBottom: 96,
          },
        ]}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
        ref={scrollViewRef}
        style={styles.shellBody}>
        {isLoadingMessages ? (
          <View style={styles.centeredPanel}>
            <ActivityIndicator color={palette.accent} />
            <Text style={styles.mutedText}>Loading messages</Text>
          </View>
        ) : null}

        {!isLoadingMessages && messages.length === 0 ? (
          <View style={styles.emptyPanel}>
            <Text style={styles.emptyTitle}>No messages yet.</Text>
            <Text style={styles.emptyStateText}>Start the conversation.</Text>
          </View>
        ) : null}

        {!isLoadingMessages && messages.length > 0 ? (
          <View style={styles.messageList}>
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
          </View>
        ) : null}

        {messageError ? <Text style={styles.errorText}>{messageError}</Text> : null}
      </ScrollView>

      {Platform.OS === 'ios' ? (
        <InputAccessoryView backgroundColor={palette.paper}>
          {renderComposer()}
        </InputAccessoryView>
      ) : (
        renderComposer()
      )}
    </KeyboardAvoidingView>
  );
}
