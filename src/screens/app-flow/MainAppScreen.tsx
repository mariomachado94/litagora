import Ionicons from '@expo/vector-icons/Ionicons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ActiveBookProfile, Book, ConnectionRequest, Match, Profile } from '@/src/types/domain';

import { ActiveBookChangeScreen } from './ActiveBookSelectionScreen';
import { ChatsScreen, ChatThreadScreen } from './ChatsScreen';
import { DiscoverScreen, ProfileDetailScreen } from './DiscoverScreen';
import { RequestDetailScreen, RequestsScreen } from './RequestsScreen';
import { SettingsScreen } from './SettingsScreen';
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
  ProfileDetail: { activeBook: Book; profile: Profile };
  ActiveBookChange: undefined;
  TopBooksEdit: undefined;
  ChatThread: { match: Match };
};

const Tab = createBottomTabNavigator<MainTabsParamList>();
const Stack = createNativeStackNavigator<AppStackParamList>();

type MainAppScreenProps = {
  activeBook: Book;
  profile: Profile;
  userId: string;
  onActiveBookChanged: (activeBookProfile: ActiveBookProfile) => void;
  onSignOut: () => void;
};

export function MainAppScreen({
  activeBook,
  profile,
  userId,
  onActiveBookChanged,
  onSignOut,
}: MainAppScreenProps) {
  const [activeTab, setActiveTab] = useState<'Profile' | 'Discover' | 'Chats'>('Discover');
  const [pendingRequestCount, setPendingRequestCount] = useState(0);

  useEffect(() => {
    let isMounted = true;

    async function loadPendingRequestCount() {
      if (!supabase) {
        return;
      }

      const { count } = await supabase
        .from('connection_requests')
        .select('id', { count: 'exact', head: true })
        .eq('to_user_id', userId)
        .eq('status', 'pending');

      if (!isMounted) {
        return;
      }

      setPendingRequestCount(count ?? 0);
    }

    loadPendingRequestCount();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  return (
    <Screen fullBleed>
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
            <Tab.Navigator
              initialRouteName="Discover"
              screenOptions={({ route }) => ({
                animation: 'shift',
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
                tabBarLabelStyle: styles.tabBarLabel,
                tabBarStyle: styles.tabBar,
                tabBarItemStyle: styles.tabBarItem,
              })}>
              <Tab.Screen
                listeners={{
                  focus: () => setActiveTab('Profile'),
                }}
                name="Profile">
                {() => (
                  <SettingsScreen
                    activeBook={activeBook}
                    onChangeActiveBook={() => navigation.navigate('ActiveBookChange')}
                    onEditTopBooks={() => navigation.navigate('TopBooksEdit')}
                    onSignOut={onSignOut}
                    profile={profile}
                    userId={userId}
                  />
                )}
              </Tab.Screen>
              <Tab.Screen
                listeners={{
                  focus: () => setActiveTab('Discover'),
                }}
                name="Discover">
                {() => (
                  <DiscoverScreen
                    activeBook={activeBook}
                    onChangeActiveBook={() => navigation.navigate('ActiveBookChange')}
                    onOpenProfile={(nextProfile) =>
                      navigation.navigate('ProfileDetail', {
                        activeBook,
                        profile: nextProfile,
                      })
                    }
                    userId={userId}
                  />
                )}
              </Tab.Screen>
              <Tab.Screen
                listeners={{
                  focus: () => setActiveTab('Chats'),
                }}
                name="Chats">
                {() => (
                  <ChatsScreen
                    currentUserId={userId}
                    onOpenMatch={(match) => navigation.navigate('ChatThread', { match })}
                  />
                )}
              </Tab.Screen>
            </Tab.Navigator>
          )}
        </Stack.Screen>

        <Stack.Screen name="Requests" options={{ title: 'Requests' }}>
          {({ navigation }) => (
            <RequestsScreen
              currentUserId={userId}
              onOpenRequest={(request) => navigation.navigate('RequestDetail', { request })}
              onPendingCountChange={setPendingRequestCount}
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="RequestDetail"
          options={({ route }) => ({
            title: route.params.request.profiles?.display_name ?? 'Request',
          })}>
          {({ navigation, route }) => (
            <RequestDetailScreen
              currentUserId={userId}
              onAccepted={() => {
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
          {({ route }) => (
            <ProfileDetailScreen
              activeBook={route.params.activeBook}
              currentUserId={userId}
              profile={route.params.profile}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="ActiveBookChange" options={{ title: 'Set your active book' }}>
          {({ navigation }) => (
            <ActiveBookChangeScreen
              userId={userId}
              onActiveBookSelected={(nextActiveBookProfile) => {
                onActiveBookChanged(nextActiveBookProfile);
                navigation.goBack();
              }}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="TopBooksEdit" options={{ title: 'Set your top books' }}>
          {() => <TopBooksEditScreen userId={userId} />}
        </Stack.Screen>
        <Stack.Screen
          name="ChatThread"
          options={({ route }) => {
            const match = route.params.match;
            const otherProfile = match.user_a_id === userId ? match.userB : match.userA;

            return {
              title: otherProfile?.display_name ?? 'Chat',
            };
          }}>
          {({ route }) => <ChatThreadScreen currentUserId={userId} match={route.params.match} />}
        </Stack.Screen>
      </Stack.Navigator>
    </Screen>
  );
}
