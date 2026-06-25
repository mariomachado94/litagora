import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking, Platform } from 'react-native';

import { supabase } from '@/src/lib/supabase';

const profilePhotosBucket = 'profile-photos';

export type LocalProfilePhoto = {
  mimeType?: string | null;
  uri: string;
};

function getExtension(uri: string, mimeType?: string | null) {
  if (mimeType === 'image/png') {
    return 'png';
  }

  if (mimeType === 'image/webp') {
    return 'webp';
  }

  const extension = uri.split('.').pop()?.toLowerCase();
  return extension && ['jpg', 'jpeg', 'png', 'webp'].includes(extension) ? extension : 'jpg';
}

function getContentType(extension: string, mimeType?: string | null) {
  if (mimeType) {
    return mimeType;
  }

  if (extension === 'png') {
    return 'image/png';
  }

  if (extension === 'webp') {
    return 'image/webp';
  }

  return 'image/jpeg';
}

async function readPhotoArrayBuffer(uri: string) {
  if (Platform.OS === 'web') {
    const response = await fetch(uri);

    if (!response.ok) {
      throw new Error('Selected image could not be read.');
    }

    return response.arrayBuffer();
  }

  const file = new File(uri);
  return file.arrayBuffer();
}

export async function uploadProfilePhoto({
  mimeType,
  uri,
  userId,
}: {
  mimeType?: string | null;
  uri: string;
  userId: string;
}) {
  if (!supabase) {
    return { errorMessage: null, publicUrl: null };
  }

  const extension = getExtension(uri, mimeType);
  const contentType = getContentType(extension, mimeType);
  const path = `${userId}/avatar-${Date.now()}.${extension}`;
  let fileBuffer: ArrayBuffer;

  try {
    fileBuffer = await readPhotoArrayBuffer(uri);
  } catch (error) {
    return {
      errorMessage: error instanceof Error ? error.message : 'Selected image could not be read.',
      publicUrl: null,
    };
  }

  if (fileBuffer.byteLength === 0) {
    return { errorMessage: 'Selected image could not be read.', publicUrl: null };
  }

  const { error } = await supabase.storage
    .from(profilePhotosBucket)
    .upload(path, fileBuffer, {
      contentType,
      upsert: true,
    });

  if (error) {
    return { errorMessage: error.message, publicUrl: null };
  }

  const { data } = supabase.storage.from(profilePhotosBucket).getPublicUrl(path);
  return { errorMessage: null, publicUrl: data.publicUrl };
}

export async function pickProfilePhoto(): Promise<{
  errorMessage: string | null;
  photo: LocalProfilePhoto | null;
}> {
  let permission = await ImagePicker.getMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    if (permission.canAskAgain) {
      permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    }
  }

  if (!permission.granted) {
    if (!permission.canAskAgain) {
      const errorMessage = 'Photo access is turned off. Enable photo access in Settings to choose a profile picture.';

      if (Platform.OS !== 'web') {
        Alert.alert('Photo access needed', errorMessage, [
          { style: 'cancel', text: 'Cancel' },
          { onPress: () => Linking.openSettings(), text: 'Open Settings' },
        ]);
      }

      return {
        errorMessage,
        photo: null,
      };
    }

    return {
      errorMessage: 'Allow photo access to choose a profile picture.',
      photo: null,
    };
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    allowsEditing: true,
    aspect: [1, 1],
    mediaTypes: ['images'],
    quality: 0.82,
  });

  if (result.canceled) {
    return { errorMessage: null, photo: null };
  }

  const asset = result.assets[0];
  return {
    errorMessage: null,
    photo: { mimeType: asset.mimeType, uri: asset.uri },
  };
}
