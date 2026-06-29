import { Image } from 'expo-image';
import { Modal, Pressable, Text, View } from 'react-native';

import { styles } from '@/src/styles/appStyles';
import { Profile } from '@/src/types/domain';

type ProfilePhotoPreviewModalProps = {
  onClose: () => void;
  profile: Profile;
  visible: boolean;
};

export function ProfilePhotoPreviewModal({
  onClose,
  profile,
  visible,
}: ProfilePhotoPreviewModalProps) {
  if (!profile.photo_url) {
    return null;
  }

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <Pressable onPress={onClose} style={styles.modalOverlay}>
        <Pressable
          onPress={(event) => event.stopPropagation()}
          style={styles.profilePhotoPreviewModal}>
          <View style={styles.profilePhotoPreviewHeader}>
            <Text numberOfLines={1} style={styles.profilePhotoPreviewTitle}>
              {profile.display_name}
            </Text>
            <Pressable onPress={onClose} style={styles.profilePhotoPreviewCloseButton}>
              <Text style={styles.profilePhotoPreviewCloseButtonText}>X</Text>
            </Pressable>
          </View>
          <View style={styles.profilePhotoPreviewImageFrame}>
            <Image
              contentFit="contain"
              source={{ uri: profile.photo_url }}
              style={styles.profilePhotoPreviewImage}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
