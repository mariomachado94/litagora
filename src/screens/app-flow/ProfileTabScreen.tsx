import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
import {
  ActiveBookProfile,
  Book,
  BookArticle,
  BookArticleSection,
  ChatListMatch,
  ChatListRow,
  Match,
  Profile,
  ProfileSearchResult,
  ProfileSearchResultRow,
} from '@/src/types/domain';

import { toChatMatch } from './ChatsScreen';
import { SettingsScreen } from './SettingsScreen';

type SwipeableControls = {
  close: () => void;
};

type ProfileTabScreenProps = {
  activeBookProfile: ActiveBookProfile & { books: Book };
  chatRefreshKey: number;
  onChangeActiveBook: () => void;
  onEditLibrary: () => void;
  onEditProfile: () => void;
  onEditTopBooks: () => void;
  onManageArticles: (section: Exclude<BookArticleSection, 'archive'>) => void;
  onOpenArticle: (article: BookArticle) => void;
  onOpenChat: (match: Match) => void;
  onOpenProfile: (details: ProfileSearchResult & { showRequestAction?: boolean }) => void;
  onOpenSearch: () => void;
  onSignOut: () => void;
  onUnreadCountChange: (count: number) => void;
  profile: Profile;
  userId: string;
};

type ProfileTabMode = 'view' | 'connections';

function getOtherProfile(match: Match, currentUserId: string) {
  return match.user_a_id === currentUserId ? match.userB : match.userA;
}

function sumUnreadMatches(matches: ChatListMatch[]) {
  return matches.reduce((total, match) => total + (match.unread_count ?? 0), 0);
}

function normalizeProfileSearchResult(row: ProfileSearchResultRow): ProfileSearchResult {
  return {
    activeBook:
      row.active_book_id && row.book_external_source && row.book_external_id && row.book_title
        ? {
            id: row.active_book_id,
            external_source: row.book_external_source,
            external_id: row.book_external_id,
            title: row.book_title,
            author: row.book_author,
            cover_url: row.book_cover_url,
          }
        : null,
    activeBookNote: row.active_book_note,
    activeBookStatus: row.active_book_status,
    profile: {
      id: row.profile_id,
      display_name: row.display_name,
      email: row.email,
      age: row.age,
      bio: row.bio,
      photo_url: row.photo_url,
      location_enabled: row.location_enabled,
    },
  };
}

function ProfileSegmentedControl({
  activeMode,
  onChangeMode,
}: {
  activeMode: ProfileTabMode;
  onChangeMode: (mode: ProfileTabMode) => void;
}) {
  return (
    <View style={styles.profileSegmentedControl}>
      <Pressable
        onPress={() => onChangeMode('view')}
        style={[
          styles.profileSegmentButton,
          activeMode === 'view' ? styles.profileSegmentButtonActive : null,
        ]}>
        <Text
          style={[
            styles.profileSegmentButtonText,
            activeMode === 'view' ? styles.profileSegmentButtonTextActive : null,
          ]}>
          View
        </Text>
      </Pressable>
      <Pressable
        onPress={() => onChangeMode('connections')}
        style={[
          styles.profileSegmentButton,
          activeMode === 'connections' ? styles.profileSegmentButtonActive : null,
        ]}>
        <Text
          style={[
            styles.profileSegmentButtonText,
            activeMode === 'connections' ? styles.profileSegmentButtonTextActive : null,
          ]}>
          Connections
        </Text>
      </Pressable>
    </View>
  );
}

function ConnectionRow({
  isRemoving,
  match,
  onOpenChat,
  onOpenProfile,
  onRemove,
  profile,
}: {
  isRemoving: boolean;
  match: ChatListMatch;
  onOpenChat: (match: ChatListMatch) => void;
  onOpenProfile: (match: ChatListMatch, profile: Profile) => void;
  onRemove: (match: ChatListMatch, profile: Profile) => void;
  profile: Profile;
}) {
  const renderRemoveAction = (
    _progress: unknown,
    _translation: unknown,
    swipeable: SwipeableControls,
  ) => (
    <View style={styles.chatRemoveAction}>
      <Pressable
        disabled={isRemoving}
        onPress={() => {
          swipeable.close();
          onRemove(match, profile);
        }}
        style={({ pressed }) => [
          styles.chatRemoveButton,
          pressed ? styles.chatRemoveButtonPressed : null,
          isRemoving ? styles.disabled : null,
        ]}>
        <Text style={styles.chatRemoveButtonText}>
          {isRemoving ? 'Removing' : 'Remove Connection'}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <ReanimatedSwipeable overshootRight={false} renderRightActions={renderRemoveAction}>
      <Pressable
        disabled={isRemoving}
        onPress={() => onOpenProfile(match, profile)}
        style={[styles.readerCard, styles.unifiedReaderCard, styles.unifiedListRow]}>
        <ProfileAvatar profile={profile} />
        <View style={styles.readerCardBody}>
          <Text numberOfLines={1} style={styles.connectionEmailText}>
            {profile.email ?? 'Email unavailable'}
          </Text>
          <Text numberOfLines={1} style={styles.readerName}>
            {profile.display_name}
          </Text>
        </View>
        <Pressable
          accessibilityLabel={`Open chat with ${profile.display_name}`}
          disabled={isRemoving}
          onPress={(event) => {
            event.stopPropagation();
            onOpenChat(match);
          }}
          style={styles.connectionChatButton}>
          <Ionicons color={palette.accentDark} name="chatbubble-ellipses-outline" size={22} />
        </Pressable>
      </Pressable>
    </ReanimatedSwipeable>
  );
}

function ConnectionsView({
  currentUserId,
  onOpenChat,
  onOpenProfile,
  onOpenSearch,
  onUnreadCountChange,
  refreshKey,
}: {
  currentUserId: string;
  onOpenChat: (match: ChatListMatch) => void;
  onOpenProfile: (match: ChatListMatch, profile: Profile) => void;
  onOpenSearch: () => void;
  onUnreadCountChange: (count: number) => void;
  refreshKey: number;
}) {
  const [matches, setMatches] = useState<ChatListMatch[]>([]);
  const [isLoadingMatches, setIsLoadingMatches] = useState(true);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [removingMatchIds, setRemovingMatchIds] = useState<string[]>([]);
  const isFocused = useIsFocused();
  const loadSequenceRef = useRef(0);
  const hasVisibleMatchesRef = useRef(false);

  useEffect(() => {
    hasVisibleMatchesRef.current = matches.length > 0;
  }, [matches.length]);

  const loadConnections = useCallback(async () => {
    if (!supabase) {
      return;
    }

    const loadSequence = loadSequenceRef.current + 1;
    loadSequenceRef.current = loadSequence;

    setIsLoadingMatches(!hasVisibleMatchesRef.current);
    setMatchError(null);

    const { data, error } = await supabase.rpc('list_user_chats');

    if (loadSequenceRef.current !== loadSequence) {
      return;
    }

    if (error) {
      setMatchError(error.message);
    } else {
      const normalizedMatches = ((data ?? []) as ChatListRow[]).map(toChatMatch);
      setMatches(normalizedMatches);
      onUnreadCountChange(sumUnreadMatches(normalizedMatches));
      hasVisibleMatchesRef.current = normalizedMatches.length > 0;
    }

    setIsLoadingMatches(false);
  }, [onUnreadCountChange]);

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
    (match: ChatListMatch, profile: Profile) => {
      Alert.alert(
        'Remove connection?',
        `This removes your connection with ${profile.display_name} and deletes the chat history for both of you.`,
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
    [removeMatch],
  );

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    void loadConnections();

    return () => {
      loadSequenceRef.current += 1;
    };
  }, [isFocused, loadConnections, refreshKey]);

  return (
    <View style={styles.profileConnectionsBody}>
      <View style={styles.profileConnectionsHeader}>
        <Pressable onPress={onOpenSearch} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Search</Text>
        </Pressable>
      </View>

      {isLoadingMatches && matches.length === 0 ? (
        <View style={[styles.centeredPanel, styles.statusInset]}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading connections</Text>
        </View>
      ) : null}

      {matchError ? <Text style={[styles.errorText, styles.statusInset]}>{matchError}</Text> : null}

      {!isLoadingMatches && !matchError && matches.length === 0 ? (
        <View style={[styles.emptyPanel, styles.statusInset]}>
          <Text style={styles.emptyTitle}>No connections yet.</Text>
          <Text style={styles.emptyStateText}>
            Accepted connection requests will appear here.
          </Text>
        </View>
      ) : null}

      {!isLoadingMatches && matches.length > 0 ? (
        <ScrollView
          contentContainerStyle={styles.unifiedList}
          keyboardShouldPersistTaps="handled"
          style={styles.shellBody}>
          {matches.map((match) => {
            const otherProfile = getOtherProfile(match, currentUserId);

            if (!otherProfile) {
              return null;
            }

            return (
              <ConnectionRow
                isRemoving={removingMatchIds.includes(match.id)}
                key={match.id}
                match={match}
                onOpenChat={onOpenChat}
                onOpenProfile={onOpenProfile}
                onRemove={confirmRemoveMatch}
                profile={otherProfile}
              />
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

export function ProfileTabScreen({
  activeBookProfile,
  chatRefreshKey,
  onChangeActiveBook,
  onEditLibrary,
  onEditProfile,
  onEditTopBooks,
  onManageArticles,
  onOpenArticle,
  onOpenChat,
  onOpenProfile,
  onOpenSearch,
  onSignOut,
  onUnreadCountChange,
  profile,
  userId,
}: ProfileTabScreenProps) {
  const [activeMode, setActiveMode] = useState<ProfileTabMode>('view');

  const openConnectionProfile = useCallback(
    (match: ChatListMatch, nextProfile: Profile) => {
      onOpenProfile({
        activeBook: match.books,
        activeBookNote: null,
        activeBookStatus: null,
        profile: nextProfile,
        showRequestAction: false,
      });
    },
    [onOpenProfile],
  );

  return (
    <View style={styles.shellBody}>
      <View style={styles.profileSegmentedControlFrame}>
        <ProfileSegmentedControl activeMode={activeMode} onChangeMode={setActiveMode} />
      </View>

      {activeMode === 'view' ? (
        <SettingsScreen
          activeBookProfile={activeBookProfile}
          onChangeActiveBook={onChangeActiveBook}
          onEditLibrary={onEditLibrary}
          onEditProfile={onEditProfile}
          onEditTopBooks={onEditTopBooks}
          onManageArticles={onManageArticles}
          onOpenArticle={onOpenArticle}
          onSignOut={onSignOut}
          profile={profile}
          userId={userId}
        />
      ) : (
        <ConnectionsView
          currentUserId={userId}
          onOpenChat={onOpenChat}
          onOpenProfile={openConnectionProfile}
          onOpenSearch={onOpenSearch}
          onUnreadCountChange={onUnreadCountChange}
          refreshKey={chatRefreshKey}
        />
      )}
    </View>
  );
}

type ProfileSearchScreenProps = {
  onOpenProfile: (details: ProfileSearchResult) => void;
};

function SearchResultRow({
  onOpenProfile,
  result,
}: {
  onOpenProfile: (details: ProfileSearchResult) => void;
  result: ProfileSearchResult;
}) {
  const email = result.profile.email;

  return (
    <Pressable
      onPress={() => onOpenProfile(result)}
      style={[styles.readerCard, styles.unifiedReaderCard, styles.unifiedListRow]}>
      <ProfileAvatar profile={result.profile} />
      <View style={styles.readerCardBody}>
        {email ? (
          <Text numberOfLines={1} style={styles.connectionEmailText}>
            {email}
          </Text>
        ) : null}
        <Text numberOfLines={1} style={styles.readerName}>
          {result.profile.display_name}
        </Text>
      </View>
    </Pressable>
  );
}

export function ProfileSearchScreen({ onOpenProfile }: ProfileSearchScreenProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProfileSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchSequenceRef = useRef(0);
  const normalizedQuery = query.trim();

  useEffect(() => {
    const searchSequence = searchSequenceRef.current + 1;
    searchSequenceRef.current = searchSequence;

    if (!supabase || normalizedQuery.length < 2) {
      setResults([]);
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    setIsSearching(true);
    setSearchError(null);

    const timeoutId = setTimeout(() => {
      async function searchProfiles() {
        const { data, error } = await supabase!.rpc('search_profiles', {
          p_query: normalizedQuery,
        });

        if (searchSequenceRef.current !== searchSequence) {
          return;
        }

        if (error) {
          setSearchError(error.message);
          setResults([]);
        } else {
          setResults(((data ?? []) as ProfileSearchResultRow[]).map(normalizeProfileSearchResult));
        }

        setIsSearching(false);
      }

      void searchProfiles();
    }, 250);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [normalizedQuery]);

  return (
    <View style={[styles.appContent, styles.shellBody, styles.profileSearchScreen]}>
      <View style={[styles.searchInputShell, styles.profileSearchInputFrame]}>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(value) => {
            setQuery(value);
            setSearchError(null);
          }}
          placeholder="Search by display name or exact email"
          placeholderTextColor={palette.mutedInk}
          style={[styles.input, styles.searchInput]}
          value={query}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} style={styles.searchClearButton}>
            <Text style={styles.searchClearButtonText}>×</Text>
          </Pressable>
        ) : null}
      </View>

      {searchError ? <Text style={[styles.errorText, styles.statusInset]}>{searchError}</Text> : null}

      {isSearching && results.length === 0 ? (
        <View style={[styles.centeredPanel, styles.statusInset]}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Searching profiles</Text>
        </View>
      ) : null}

      {results.length > 0 ? (
        <FlatList
          contentContainerStyle={styles.profileSearchResultsList}
          data={results}
          keyExtractor={(result) => result.profile.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => <SearchResultRow onOpenProfile={onOpenProfile} result={item} />}
          style={styles.shellBody}
        />
      ) : null}
    </View>
  );
}
