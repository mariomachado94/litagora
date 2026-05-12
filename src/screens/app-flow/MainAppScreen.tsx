import Ionicons from '@expo/vector-icons/Ionicons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { Book, Profile } from '@/src/types/domain';

import { ChatsScreen } from './ChatsScreen';
import { DiscoverScreen } from './DiscoverScreen';
import { RequestsScreen } from './RequestsScreen';
import { SettingsScreen } from './SettingsScreen';

const Tab = createBottomTabNavigator<{
  Discover: undefined;
  Chat: undefined;
}>();

type MainAppScreenProps = {
  activeBook: Book;
  profile: Profile;
  userId: string;
  onChangeActiveBook: () => void;
  onSignOut: () => void;
};

export function MainAppScreen({
  activeBook,
  profile,
  userId,
  onChangeActiveBook,
  onSignOut,
}: MainAppScreenProps) {
  const [activePage, setActivePage] = useState<'tabs' | 'requests' | 'settings'>('tabs');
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
    <Screen>
      <View style={styles.shell}>
        {activePage === 'tabs' ? (
          <View style={styles.shellHeader}>
            <View style={styles.shellHeaderCopy}>
              <Text style={styles.shellBrand}>Bookie</Text>
            </View>
            <View style={styles.shellHeaderActions}>
              <Pressable onPress={() => setActivePage('requests')} style={styles.iconButton}>
                <Ionicons color="#ffffff" name="notifications-outline" size={20} />
                {pendingRequestCount > 0 ? (
                  <View style={styles.notificationBadge}>
                    <Text style={styles.notificationBadgeText}>
                      {pendingRequestCount > 9 ? '9+' : pendingRequestCount}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable onPress={() => setActivePage('settings')} style={styles.iconButton}>
                <Ionicons color="#ffffff" name="person-circle-outline" size={20} />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.detailHeader}>
            <Pressable onPress={() => setActivePage('tabs')} style={styles.backButton}>
              <Ionicons color={styles.linkButtonText.color} name="chevron-back" size={20} />
              <Text style={styles.linkButtonText}>Back</Text>
            </Pressable>
            <Text style={styles.detailHeaderTitle}>
              {activePage === 'requests' ? 'Requests' : 'Settings'}
            </Text>
            <View style={styles.headerSpacer} />
          </View>
        )}

        <View style={styles.shellBody}>
          {activePage === 'requests' ? (
            <RequestsScreen
              currentUserId={userId}
              onPendingCountChange={setPendingRequestCount}
            />
          ) : activePage === 'settings' ? (
            <SettingsScreen
              activeBook={activeBook}
              onChangeActiveBook={onChangeActiveBook}
              onSignOut={onSignOut}
              profile={profile}
            />
          ) : (
            <Tab.Navigator
              initialRouteName="Discover"
              screenOptions={({ route }) => ({
                animation: 'shift',
                headerShown: false,
                sceneStyle: styles.tabScene,
                tabBarActiveTintColor: '#ffffff',
                tabBarInactiveTintColor: '#f2d6e1',
                tabBarIcon: ({ color, size, focused }) => (
                  <Ionicons
                    color={color}
                    name={
                      route.name === 'Discover'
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
              <Tab.Screen name="Discover">
                {() => <DiscoverScreen activeBook={activeBook} userId={userId} />}
              </Tab.Screen>
              <Tab.Screen name="Chat">
                {() => <ChatsScreen currentUserId={userId} />}
              </Tab.Screen>
            </Tab.Navigator>
          )}
        </View>
      </View>
    </Screen>
  );
}
