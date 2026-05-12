import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { Match, MatchRow, Message } from '@/src/types/domain';

type ChatsScreenProps = {
  currentUserId: string;
};

export function ChatsScreen({ currentUserId }: ChatsScreenProps) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [isLoadingMatches, setIsLoadingMatches] = useState(true);
  const [matchError, setMatchError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadMatches() {
      if (!supabase) {
        return;
      }

      setIsLoadingMatches(true);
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

      if (!isMounted) {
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
      }

      setIsLoadingMatches(false);
    }

    loadMatches();

    return () => {
      isMounted = false;
    };
  }, [currentUserId]);

  if (selectedMatch) {
    return (
      <ChatThreadScreen
        currentUserId={currentUserId}
        match={selectedMatch}
        onBack={() => setSelectedMatch(null)}
      />
    );
  }

  return (
    <View style={styles.appContent}>
      <Text style={styles.kicker}>Chats</Text>
      <Text style={styles.title}>Your matches</Text>

      {isLoadingMatches ? (
        <View style={styles.centeredPanel}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading chats</Text>
        </View>
      ) : null}

      {matchError ? <Text style={styles.errorText}>{matchError}</Text> : null}

      {!isLoadingMatches && !matchError && matches.length === 0 ? (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyTitle}>No chats yet.</Text>
          <Text style={styles.emptyStateText}>
            Accepted requests become matches, and matches open chats here.
          </Text>
        </View>
      ) : null}

      {!isLoadingMatches && matches.length > 0 ? (
        <View style={styles.readerList}>
          {matches.map((match) => {
            const otherProfile = match.user_a_id === currentUserId ? match.userB : match.userA;

            return (
              <Pressable
                key={match.id}
                onPress={() => setSelectedMatch(match)}
                style={styles.readerCard}>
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
  onBack: () => void;
};

function ChatThreadScreen({ currentUserId, match, onBack }: ChatThreadScreenProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageBody, setMessageBody] = useState('');
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const otherProfile = match.user_a_id === currentUserId ? match.userB : match.userA;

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
  }

  return (
    <View style={styles.appContent}>
      <Pressable onPress={onBack} style={styles.linkButton}>
        <Text style={styles.linkButtonText}>Back to Chats</Text>
      </Pressable>

      <View style={styles.activeBookCard}>
        <Text style={styles.cardLabel}>Chat with</Text>
        <Text style={styles.cardTitle}>{otherProfile?.display_name ?? 'Unknown reader'}</Text>
        <Text style={styles.cardMeta}>Matched on {match.books?.title ?? 'a shared book'}</Text>
      </View>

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

      <View style={styles.chatComposer}>
        <TextInput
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
          style={[styles.button, isSendingMessage && styles.disabled]}>
          <View style={styles.buttonContent}>
            {isSendingMessage ? <ActivityIndicator color="#ffffff" size="small" /> : null}
            <Text style={styles.buttonText}>Send</Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}
