import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
import { styles } from '@/src/styles/appStyles';
import { Book } from '@/src/types/domain';

import { ChatsScreen } from './ChatsScreen';
import { DiscoverScreen } from './DiscoverScreen';
import { RequestsScreen } from './RequestsScreen';

type MainAppScreenProps = {
  activeBook: Book;
  displayName: string;
  userId: string;
  onChangeActiveBook: () => void;
  onSignOut: () => void;
};

export function MainAppScreen({
  activeBook,
  displayName,
  userId,
  onChangeActiveBook,
  onSignOut,
}: MainAppScreenProps) {
  const [activeView, setActiveView] = useState<'discover' | 'requests' | 'chats'>('discover');

  return (
    <Screen>
      <View style={styles.appContent}>
        <View style={styles.segmentedControl}>
          <Pressable
            onPress={() => setActiveView('discover')}
            style={[
              styles.segmentedButton,
              activeView === 'discover' && styles.segmentedButtonActive,
            ]}>
            <Text
              style={[
                styles.segmentedButtonText,
                activeView === 'discover' && styles.segmentedButtonTextActive,
              ]}>
              Discover
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveView('requests')}
            style={[
              styles.segmentedButton,
              activeView === 'requests' && styles.segmentedButtonActive,
            ]}>
            <Text
              style={[
                styles.segmentedButtonText,
                activeView === 'requests' && styles.segmentedButtonTextActive,
              ]}>
              Requests
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveView('chats')}
            style={[
              styles.segmentedButton,
              activeView === 'chats' && styles.segmentedButtonActive,
            ]}>
            <Text
              style={[
                styles.segmentedButtonText,
                activeView === 'chats' && styles.segmentedButtonTextActive,
              ]}>
              Chats
            </Text>
          </Pressable>
        </View>

        {activeView === 'discover' ? (
          <DiscoverScreen
            activeBook={activeBook}
            displayName={displayName}
            userId={userId}
            onChangeActiveBook={onChangeActiveBook}
            onSignOut={onSignOut}
          />
        ) : activeView === 'requests' ? (
          <RequestsScreen currentUserId={userId} />
        ) : (
          <ChatsScreen currentUserId={userId} />
        )}
      </View>
    </Screen>
  );
}
