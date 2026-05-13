import { Pressable, Text, View } from 'react-native';

import { styles } from '@/src/styles/appStyles';
import { Book, Profile } from '@/src/types/domain';

type SettingsScreenProps = {
  activeBook: Book;
  onChangeActiveBook: () => void;
  onSignOut: () => void;
  profile: Profile;
};

export function SettingsScreen({
  activeBook,
  onChangeActiveBook,
  onSignOut,
  profile,
}: SettingsScreenProps) {
  return (
    <View style={styles.insetContentWithTopSpacing}>
      <View style={styles.profileHero}>
        <View style={styles.largeAvatarPlaceholder}>
          <Text style={styles.largeAvatarText}>
            {profile.display_name.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.profileName}>
          {profile.display_name}
          {profile.age ? `, ${profile.age}` : ''}
        </Text>
        {profile.bio ? (
          <Text style={styles.profileBio}>{profile.bio}</Text>
        ) : (
          <Text style={styles.readerBioMuted}>No bio yet.</Text>
        )}
      </View>

      <View style={styles.activeBookCard}>
        <Text style={styles.cardLabel}>Current active book</Text>
        <Text style={styles.cardTitle}>{activeBook.title}</Text>
        <Text style={styles.cardMeta}>{activeBook.author ?? 'Unknown author'}</Text>
      </View>

      <View style={styles.actions}>
        <Pressable onPress={onChangeActiveBook} style={styles.button}>
          <Text style={styles.buttonText}>Change active book</Text>
        </Pressable>
        <Pressable onPress={onSignOut} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Sign out</Text>
        </Pressable>
      </View>
    </View>
  );
}
