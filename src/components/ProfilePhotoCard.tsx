import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { ProfileAvatar } from '@/src/components/ProfileAvatar';
import { styles } from '@/src/styles/appStyles';
import { Profile } from '@/src/types/domain';

type ProfilePhotoCardProps = {
  disabled?: boolean;
  onPress: () => void;
  photoUrl: string | null;
  profile: Profile | null;
};

export function ProfilePhotoCard({
  disabled = false,
  onPress,
  photoUrl,
  profile,
}: ProfilePhotoCardProps) {
  return (
    <View style={styles.profilePhotoEditPanel}>
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={styles.largeAvatarImage} />
      ) : (
        <ProfileAvatar profile={profile} size="large" />
      )}
      <Pressable disabled={disabled} onPress={onPress} style={styles.secondaryButton}>
        <Text style={styles.secondaryButtonText}>{photoUrl ? 'Change photo' : 'Add photo'}</Text>
      </Pressable>
    </View>
  );
}
