import Ionicons from '@expo/vector-icons/Ionicons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';

import { ProfileAvatar } from '@/src/components/ProfileAvatar';
import { Screen } from '@/src/components/Screen';
import { canUsePushNotificationsRuntime, setAppIconBadgeCount } from '@/src/lib/notifications';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import {
  ActiveBookProfile,
  Book,
  BookArticle,
  BookArticleSection,
  ConnectionRequest,
  Match,
  Profile,
  ChatListRow,
} from '@/src/types/domain';

import { ActiveBookChangeScreen } from './ActiveBookSelectionScreen';
import { ArticleEditorScreen, ArticlePickerScreen } from './BookArticleScreens';
import { ChatsScreen, ChatThreadScreen, toChatMatch } from './ChatsScreen';
import { DiscoverScreen, ProfileDetailScreen } from './DiscoverScreen';
import { LibraryEditScreen } from './LibraryScreen';
import { ProfileSearchScreen, ProfileTabScreen } from './ProfileTabScreen';
import { RequestDetailScreen, RequestsScreen } from './RequestsScreen';
import { ProfileEditScreen } from './ProfileEditScreen';
import { TopBooksEditScreen } from './TopBooksScreen';

type MainTabsParamList = {
  Profile: undefined;
  Discover: undefined;
  Chats: undefined;
};

type AppStackParamList = {
  MainTabs: undefined;
  Requests: undefined;
  RequestDetail: { request: ConnectionRequest };
  ProfileDetail: {
    activeBook: Book | null;
    activeBookNote: string | null;
    activeBookStatus: ActiveBookProfile['active_book_status'] | null;
    contextLabel?: string;
    profile: Profile;
    showRequestAction?: boolean;
  };
  ProfileSearch: undefined;
  ProfileEdit: undefined;
  ActiveBookChange: undefined;
  LibraryEdit: undefined;
  TopBooksEdit: undefined;
  ArticlePicker: { section: Exclude<BookArticleSection, 'archive'> };
  ArticleEditor: {
    article: BookArticle | null;
    authorName?: string;
    book: Book;
    isReadOnly?: boolean;
  };
  ChatThread: { match: Match };
};

const Tab = createBottomTabNavigator<MainTabsParamList>();
const Stack = createNativeStackNavigator<AppStackParamList>();

type NotificationNavigation = {
  navigate: (screen: keyof AppStackParamList, params?: AppStackParamList[keyof AppStackParamList]) => void;
};

type PushNotificationData = {
  type?: unknown;
  matchId?: unknown;
  requestId?: unknown;
};

async function loadMatchFromNotification(matchId: string) {
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase.rpc('list_user_chats');

  if (error) {
    return null;
  }

  const matches = ((data ?? []) as ChatListRow[]).map(toChatMatch);
  return matches.find((match) => match.id === matchId) ?? null;
}

function NotificationResponseHandler({
  navigation,
}: {
  navigation: NotificationNavigation;
}) {
  const handledResponseIdRef = useRef<string | null>(null);

  const handleNotificationResponse = useCallback(
    async (response: Notifications.NotificationResponse | null) => {
      if (!response) {
        return;
      }

      const responseId = response.notification.request.identifier;

      if (handledResponseIdRef.current === responseId) {
        return;
      }

      handledResponseIdRef.current = responseId;

      const data = response.notification.request.content.data as PushNotificationData;

      if (data.type === 'connection_request.created') {
        navigation.navigate('Requests');
        return;
      }

      if (data.type === 'message.created' && typeof data.matchId === 'string') {
        const match = await loadMatchFromNotification(data.matchId);

        if (match) {
          navigation.navigate('ChatThread', { match });
          return;
        }

        navigation.navigate('MainTabs');
      }
    },
    [navigation],
  );

  useEffect(() => {
    if (!canUsePushNotificationsRuntime()) {
      return;
    }

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      void handleNotificationResponse(response);
    });

    void Notifications.getLastNotificationResponseAsync().then(handleNotificationResponse);

    return () => {
      subscription.remove();
    };
  }, [handleNotificationResponse]);

  return null;
}

function ChatHeaderTitle({
  onPress,
  profile,
}: {
  onPress: () => void;
  profile: Profile | null;
}) {
  return (
    <Pressable disabled={!profile} onPress={onPress} style={styles.chatHeaderTitleButton}>
      <ProfileAvatar profile={profile} size="tiny" />
      <Text numberOfLines={1} style={styles.chatHeaderTitleText}>
        {profile?.display_name ?? 'Chat'}
      </Text>
    </Pressable>
  );
}

type MainAppScreenProps = {
  activeBookProfile: ActiveBookProfile & { books: Book };
  profile: Profile;
  userId: string;
  onActiveBookChanged: (activeBookProfile: ActiveBookProfile) => void;
  onSignOut: () => void;
};

export function MainAppScreen({
  activeBookProfile,
  profile,
  userId,
  onActiveBookChanged,
  onSignOut,
}: MainAppScreenProps) {
  const activeBook = activeBookProfile.books;
  const [activeTab, setActiveTab] = useState<'Profile' | 'Discover' | 'Chats'>('Discover');
  const [currentProfile, setCurrentProfile] = useState(profile);
  const [discoverRefreshKey, setDiscoverRefreshKey] = useState(0);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [requestRefreshKey, setRequestRefreshKey] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [chatRefreshKey, setChatRefreshKey] = useState(0);

  useEffect(() => {
    setCurrentProfile(profile);
  }, [profile]);

  const loadPendingRequestCount = useCallback(async () => {
    if (!supabase) {
      return null;
    }

    const { count, error } = await supabase
      .from('connection_requests')
      .select('id', { count: 'exact', head: true })
      .eq('to_user_id', userId)
      .eq('status', 'pending');

    if (error) {
      return null;
    }

    const nextCount = count ?? 0;
    setPendingRequestCount(nextCount);
    return nextCount;
  }, [userId]);

  useEffect(() => {
    void loadPendingRequestCount();
  }, [loadPendingRequestCount]);

  const refreshRequestState = useCallback(() => {
    void loadPendingRequestCount();
    setRequestRefreshKey((currentKey) => currentKey + 1);
  }, [loadPendingRequestCount]);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    const supabaseClient = supabase;
    const channel = supabaseClient
      .channel(`main-incoming-requests:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'connection_requests',
          filter: `to_user_id=eq.${userId}`,
        },
        refreshRequestState,
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(channel);
    };
  }, [refreshRequestState, userId]);

  const loadUnreadChatCount = useCallback(async () => {
    if (!supabase) {
      return null;
    }

    const { data, error } = await supabase.rpc('count_unread_messages');

    if (error) {
      return null;
    }

    const nextCount = typeof data === 'number' ? data : 0;
    setUnreadChatCount(nextCount);
    return nextCount;
  }, []);

  useEffect(() => {
    void loadUnreadChatCount();
  }, [loadUnreadChatCount]);

  useEffect(() => {
    void setAppIconBadgeCount(pendingRequestCount + unreadChatCount);
  }, [pendingRequestCount, unreadChatCount]);

  const refreshBadgeState = useCallback(async () => {
    const [nextPendingRequestCount, nextUnreadChatCount] = await Promise.all([
      loadPendingRequestCount(),
      loadUnreadChatCount(),
    ]);

    if (nextPendingRequestCount === null || nextUnreadChatCount === null) {
      return;
    }

    await setAppIconBadgeCount(nextPendingRequestCount + nextUnreadChatCount);
  }, [loadPendingRequestCount, loadUnreadChatCount]);

  useEffect(() => {
    if (!canUsePushNotificationsRuntime()) {
      return;
    }

    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        void refreshBadgeState();
      }
    });

    void refreshBadgeState();

    return () => {
      subscription.remove();
    };
  }, [refreshBadgeState]);

  useEffect(() => {
    if (!canUsePushNotificationsRuntime()) {
      return;
    }

    const subscription = Notifications.addNotificationReceivedListener(() => {
      void refreshBadgeState();
    });

    return () => {
      subscription.remove();
    };
  }, [refreshBadgeState]);

  const refreshChatState = useCallback(() => {
    void loadUnreadChatCount();
    setChatRefreshKey((currentKey) => currentKey + 1);
  }, [loadUnreadChatCount]);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    const supabaseClient = supabase;
    const channel = supabaseClient
      .channel(`main-unread-chats:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        refreshChatState,
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(channel);
    };
  }, [refreshChatState, userId]);

  return (
    <Screen edges={['left', 'right', 'bottom']} fullBleed>
      <Stack.Navigator
        screenOptions={{
          contentStyle: styles.stackContent,
          headerBackButtonDisplayMode: 'minimal',
          headerBackTitle: '',
          headerBackground: () => <View style={styles.stackHeaderBackground} />,
          headerShadowVisible: false,
          headerStyle: styles.stackHeader,
          headerTintColor: palette.accentDark,
          headerTitleAlign: 'left',
          headerTitleStyle: styles.stackHeaderTitle,
        }}>
        <Stack.Screen
          name="MainTabs"
          options={({ navigation }) => ({
            headerRight: () => (
              <View style={styles.stackHeaderActions}>
                <Pressable
                  onPress={() => navigation.navigate('Requests')}
                  style={styles.stackHeaderIconButton}>
                  <Ionicons color={styles.linkButtonText.color} name="notifications-outline" size={20} />
                  {pendingRequestCount > 0 ? (
                    <View style={styles.notificationBadge}>
                      <Text style={styles.notificationBadgeText}>
                        {pendingRequestCount > 9 ? '9+' : pendingRequestCount}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              </View>
            ),
            title: activeTab,
          })}>
          {({ navigation }) => (
            <>
              <NotificationResponseHandler navigation={navigation} />
              <Tab.Navigator
              initialRouteName="Discover"
              screenOptions={({ route }) => ({
                animation: 'none',
                headerShown: false,
                sceneStyle: styles.tabScene,
                tabBarActiveTintColor: palette.accentDark,
                tabBarInactiveTintColor: palette.mutedInk,
                tabBarIcon: ({ color, size, focused }) => (
                  <Ionicons
                    color={color}
                    name={
                      route.name === 'Profile'
                        ? focused
                          ? 'person-circle'
                          : 'person-circle-outline'
                        : route.name === 'Discover'
                        ? focused
                          ? 'compass'
                          : 'compass-outline'
                        : focused
                          ? 'chatbubbles'
                          : 'chatbubbles-outline'
                    }
                    size={size}
                  />
                ),
                tabBarBadge:
                  route.name === 'Chats' && unreadChatCount > 0
                    ? unreadChatCount > 9
                      ? '9+'
                      : unreadChatCount
                    : undefined,
                tabBarLabelStyle: styles.tabBarLabel,
                tabBarStyle: styles.tabBar,
                tabBarItemStyle: styles.tabBarItem,
              })}>
              <Tab.Screen
                listeners={{
                  focus: () => {
                    setActiveTab('Profile');
                    refreshRequestState();
                  },
                }}
                name="Profile">
                {() => (
                  <ProfileTabScreen
                    activeBookProfile={activeBookProfile}
                    chatRefreshKey={chatRefreshKey}
                    onChangeActiveBook={() => navigation.navigate('ActiveBookChange')}
                    onEditLibrary={() => navigation.navigate('LibraryEdit')}
                    onEditProfile={() => navigation.navigate('ProfileEdit')}
                    onEditTopBooks={() => navigation.navigate('TopBooksEdit')}
                    onManageArticles={(section) => navigation.navigate('ArticlePicker', { section })}
                    onOpenArticle={(article) => {
                      if (!article.books) {
                        return;
                      }

                      navigation.navigate('ArticleEditor', {
                        article,
                        book: article.books,
                        isReadOnly: false,
                      });
                    }}
                    onOpenChat={(match) => navigation.navigate('ChatThread', { match })}
                    onOpenProfile={(details) =>
                      navigation.navigate('ProfileDetail', {
                        activeBook: details.activeBook,
                        activeBookNote: details.activeBookNote,
                        activeBookStatus: details.activeBookStatus,
                        contextLabel: details.showRequestAction === false ? 'Matched on' : undefined,
                        profile: details.profile,
                        showRequestAction: details.showRequestAction,
                      })
                    }
                    onOpenSearch={() => navigation.navigate('ProfileSearch')}
                    onSignOut={onSignOut}
                    onUnreadCountChange={setUnreadChatCount}
                    profile={currentProfile}
                    userId={userId}
                  />
                )}
              </Tab.Screen>
              <Tab.Screen
                listeners={{
                  focus: () => {
                    setActiveTab('Discover');
                    refreshRequestState();
                  },
                  tabPress: () => {
                    setActiveTab('Discover');
                    setDiscoverRefreshKey((currentKey) => currentKey + 1);
                    refreshRequestState();
                  },
                }}
                name="Discover">
                {() => (
                  <DiscoverScreen
                    activeBook={activeBook}
                    activeBookNote={activeBookProfile.active_book_note}
                    activeBookStatus={activeBookProfile.active_book_status}
                    onChangeActiveBook={() => navigation.navigate('ActiveBookChange')}
                    onOpenProfile={(nextReader) =>
                      navigation.navigate('ProfileDetail', {
                        activeBook,
                        activeBookNote: nextReader.active_book_note,
                        activeBookStatus: nextReader.active_book_status ?? 'starting',
                        profile: nextReader.profiles,
                      })
                    }
                    refreshKey={discoverRefreshKey}
                    userId={userId}
                  />
                )}
              </Tab.Screen>
              <Tab.Screen
                listeners={{
                  focus: () => {
                    setActiveTab('Chats');
                    refreshRequestState();
                  },
                }}
                name="Chats">
                {() => (
                  <ChatsScreen
                    currentUserId={userId}
                    onUnreadCountChange={setUnreadChatCount}
                    onOpenMatch={(match) => navigation.navigate('ChatThread', { match })}
                    refreshKey={chatRefreshKey}
                  />
                )}
              </Tab.Screen>
              </Tab.Navigator>
            </>
          )}
        </Stack.Screen>

        <Stack.Screen name="Requests" options={{ title: 'Connection Requests' }}>
          {({ navigation }) => (
            <RequestsScreen
              currentUserId={userId}
              onOpenRequest={(request) => navigation.navigate('RequestDetail', { request })}
              onPendingCountChange={setPendingRequestCount}
              refreshKey={requestRefreshKey}
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="RequestDetail"
          options={({ route }) => ({
            title: route.params.request.profiles?.display_name ?? 'Connection Request',
          })}>
          {({ navigation, route }) => (
            <RequestDetailScreen
              currentUserId={userId}
              onAccepted={() => {
                setPendingRequestCount((currentCount) => Math.max(0, currentCount - 1));
                navigation.goBack();
              }}
              onOpenArticle={(article) => {
                if (!article.books) {
                  return;
                }

                navigation.navigate('ArticleEditor', {
                  article,
                  authorName: route.params.request.profiles?.display_name,
                  book: article.books,
                  isReadOnly: true,
                });
              }}
              onRejected={() => {
                setPendingRequestCount((currentCount) => Math.max(0, currentCount - 1));
                navigation.goBack();
              }}
              request={route.params.request}
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="ProfileDetail"
          options={({ route }) => ({
            title: route.params.profile.display_name,
          })}>
          {({ navigation, route }) => (
            <ProfileDetailScreen
              activeBook={route.params.activeBook}
              activeBookNote={route.params.activeBookNote}
              activeBookStatus={route.params.activeBookStatus}
              contextLabel={route.params.contextLabel}
              currentUserId={userId}
              onOpenArticle={(article) => {
                if (!article.books) {
                  return;
                }

                navigation.navigate('ArticleEditor', {
                  article,
                  authorName: route.params.profile.display_name,
                  book: article.books,
                  isReadOnly: true,
                });
              }}
              profile={route.params.profile}
              showRequestAction={route.params.showRequestAction}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="ProfileSearch" options={{ title: 'Search profiles' }}>
          {({ navigation }) => (
            <ProfileSearchScreen
              onOpenProfile={(details) =>
                navigation.navigate('ProfileDetail', {
                  activeBook: details.activeBook,
                  activeBookNote: details.activeBookNote,
                  activeBookStatus: details.activeBookStatus,
                  profile: details.profile,
                })
              }
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="ActiveBookChange" options={{ title: 'Set your active book' }}>
          {({ navigation }) => (
            <ActiveBookChangeScreen
              activeBookProfile={activeBookProfile}
              userId={userId}
              onCancel={() => navigation.goBack()}
              onActiveBookSelected={(nextActiveBookProfile) => {
                onActiveBookChanged(nextActiveBookProfile);
                navigation.goBack();
              }}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="ProfileEdit" options={{ title: 'Edit profile' }}>
          {({ navigation }) => (
            <ProfileEditScreen
              profile={currentProfile}
              userId={userId}
              onCancel={() => navigation.goBack()}
              onProfileSaved={(nextProfile) => {
                setCurrentProfile(nextProfile);
                navigation.goBack();
              }}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="TopBooksEdit" options={{ title: 'Set your top books' }}>
          {() => <TopBooksEditScreen userId={userId} />}
        </Stack.Screen>
        <Stack.Screen name="LibraryEdit" options={{ title: 'Edit library' }}>
          {() => <LibraryEditScreen userId={userId} />}
        </Stack.Screen>
        <Stack.Screen
          name="ArticlePicker"
          options={({ route }) => ({
            title: route.params.section === 'top' ? 'Top book articles' : 'Library articles',
          })}>
          {({ navigation, route }) => (
            <ArticlePickerScreen
              section={route.params.section}
              userId={userId}
              onOpenArticle={({ article, book }) =>
                navigation.navigate('ArticleEditor', {
                  article,
                  book,
                  isReadOnly: false,
                })
              }
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="ArticleEditor"
          options={({ route }) => ({
            title:
              route.params.isReadOnly && route.params.authorName
                ? `Article by ${route.params.authorName}`
                : route.params.isReadOnly
                ? 'Article'
                : 'Edit article',
          })}>
          {({ navigation, route }) => (
            <ArticleEditorScreen
              article={route.params.article}
              book={route.params.book}
              isReadOnly={route.params.isReadOnly}
              userId={userId}
              onDone={() => navigation.popTo('MainTabs')}
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="ChatThread"
          options={({ navigation, route }) => {
            const match = route.params.match;
            const otherProfile = match.user_a_id === userId ? match.userB : match.userA;
            const openProfile = () => {
              if (!otherProfile) {
                return;
              }

              navigation.navigate('ProfileDetail', {
                activeBook: match.books,
                activeBookNote: null,
                activeBookStatus: null,
                contextLabel: 'Matched on',
                profile: otherProfile,
                showRequestAction: false,
              });
            };

            return {
              headerTitle: () => <ChatHeaderTitle onPress={openProfile} profile={otherProfile} />,
              headerTitleAlign: 'center',
              headerStyle: styles.chatStackHeader,
              title: otherProfile?.display_name ?? 'Chat',
            };
          }}>
          {({ route }) => (
            <ChatThreadScreen
              currentUserId={userId}
              match={route.params.match}
              onReadStateChange={refreshChatState}
            />
          )}
        </Stack.Screen>
      </Stack.Navigator>
    </Screen>
  );
}
