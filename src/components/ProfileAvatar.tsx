import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { styles } from '@/src/styles/appStyles';
import { Profile } from '@/src/types/domain';

type ProfileAvatarProps = {
  profile: Profile | null;
  size?: 'small' | 'large';
};

export function ProfileAvatar({ profile, size = 'small' }: ProfileAvatarProps) {
  const isLarge = size === 'large';
  const initial = profile?.display_name.slice(0, 1).toUpperCase() ?? '?';
  const containerStyle = isLarge ? styles.largeAvatarPlaceholder : styles.avatarPlaceholder;
  const imageStyle = isLarge ? styles.largeAvatarImage : styles.avatarImage;
  const textStyle = isLarge ? styles.largeAvatarText : styles.avatarText;

  if (profile?.photo_url) {
    return <Image source={{ uri: profile.photo_url }} style={[containerStyle, imageStyle]} />;
  }

  return (
    <View style={containerStyle}>
      <Text style={textStyle}>{initial}</Text>
    </View>
  );
}
