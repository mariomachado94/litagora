import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking, Platform } from 'react-native';

import { supabase } from '@/src/lib/supabase';

const chatMediaBucket = 'chat-media';
const maxChatMediaBytes = 10 * 1024 * 1024;
const signedUrlTtlSeconds = 60 * 60 * 12;
const allowedImageMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const signedUrlCache = new Map<string, { expiresAt: number; url: string }>();

export type LocalChatMedia = {
  height: number | null;
  mimeType: string;
  sizeBytes: number;
  type: 'image' | 'gif';
  uri: string;
  width: number | null;
};

function extensionFromMimeType(mimeType: string) {
  if (mimeType === 'image/png') {
    return 'png';
  }

  if (mimeType === 'image/webp') {
    return 'webp';
  }

  if (mimeType === 'image/gif') {
    return 'gif';
  }

  return 'jpg';
}

function mimeTypeFromUri(uri: string, mimeType?: string | null) {
  if (mimeType && allowedImageMimeTypes.includes(mimeType)) {
    return mimeType;
  }

  const extension = uri.split('.').pop()?.toLowerCase();

  if (extension === 'png') {
    return 'image/png';
  }

  if (extension === 'webp') {
    return 'image/webp';
  }

  if (extension === 'gif') {
    return 'image/gif';
  }

  if (extension === 'jpg' || extension === 'jpeg') {
    return 'image/jpeg';
  }

  return null;
}

async function readMediaArrayBuffer(uri: string) {
  if (Platform.OS === 'web') {
    const response = await fetch(uri);

    if (!response.ok) {
      throw new Error('Selected media could not be read.');
    }

    return response.arrayBuffer();
  }

  const file = new File(uri);
  return file.arrayBuffer();
}

async function getMediaSizeBytes(uri: string, assetFileSize?: number | null) {
  if (typeof assetFileSize === 'number' && assetFileSize > 0) {
    return assetFileSize;
  }

  if (Platform.OS === 'web') {
    const response = await fetch(uri);

    if (!response.ok) {
      return 0;
    }

    return (await response.arrayBuffer()).byteLength;
  }

  const file = new File(uri);
  return file.size;
}

function chatMediaPath({
  extension,
  matchId,
  userId,
}: {
  extension: string;
  matchId: string;
  userId: string;
}) {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `${matchId}/${userId}/${Date.now()}-${randomPart}.${extension}`;
}

export async function pickChatMedia(): Promise<{
  errorMessage: string | null;
  media: LocalChatMedia | null;
}> {
  let permission = await ImagePicker.getMediaLibraryPermissionsAsync();

  if (!permission.granted && permission.canAskAgain) {
    permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  }

  if (!permission.granted) {
    const errorMessage = permission.canAskAgain
      ? 'Allow photo access to send photos and GIFs.'
      : 'Photo access is turned off. Enable photo access in Settings to send photos and GIFs.';

    if (!permission.canAskAgain && Platform.OS !== 'web') {
      Alert.alert('Photo access needed', errorMessage, [
        { style: 'cancel', text: 'Cancel' },
        { onPress: () => Linking.openSettings(), text: 'Open Settings' },
      ]);
    }

    return { errorMessage, media: null };
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    allowsEditing: false,
    mediaTypes: ['images'],
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    quality: 1,
  });

  if (result.canceled) {
    return { errorMessage: null, media: null };
  }

  const asset = result.assets[0];
  const mimeType = mimeTypeFromUri(asset.uri, asset.mimeType);
  const sizeBytes = await getMediaSizeBytes(asset.uri, asset.fileSize);

  if (!mimeType || !allowedImageMimeTypes.includes(mimeType)) {
    return { errorMessage: 'Choose a JPEG, PNG, WebP, or GIF.', media: null };
  }

  if (sizeBytes <= 0) {
    return { errorMessage: 'Selected media could not be read.', media: null };
  }

  if (sizeBytes > maxChatMediaBytes) {
    return { errorMessage: 'Choose an image or GIF smaller than 10 MB.', media: null };
  }

  return {
    errorMessage: null,
    media: {
      height: asset.height ?? null,
      mimeType,
      sizeBytes,
      type: mimeType === 'image/gif' ? 'gif' : 'image',
      uri: asset.uri,
      width: asset.width ?? null,
    },
  };
}

export async function uploadChatMedia({
  matchId,
  media,
  userId,
}: {
  matchId: string;
  media: LocalChatMedia;
  userId: string;
}) {
  if (!supabase) {
    return { errorMessage: null, path: null };
  }

  let mediaBuffer: ArrayBuffer;

  try {
    mediaBuffer = await readMediaArrayBuffer(media.uri);
  } catch (error) {
    return {
      errorMessage: error instanceof Error ? error.message : 'Selected media could not be read.',
      path: null,
    };
  }

  if (mediaBuffer.byteLength === 0) {
    return { errorMessage: 'Selected media could not be read.', path: null };
  }

  if (mediaBuffer.byteLength > maxChatMediaBytes) {
    return { errorMessage: 'Choose an image or GIF smaller than 10 MB.', path: null };
  }

  const extension = extensionFromMimeType(media.mimeType);
  const path = chatMediaPath({ extension, matchId, userId });
  const { error } = await supabase.storage.from(chatMediaBucket).upload(path, mediaBuffer, {
    contentType: media.mimeType,
    upsert: false,
  });

  if (error) {
    return { errorMessage: error.message, path: null };
  }

  return { errorMessage: null, path };
}

export async function createChatMediaSignedUrl(path: string) {
  if (!supabase) {
    return null;
  }

  const cachedUrl = signedUrlCache.get(path);
  const cacheRefreshWindowMs = 60 * 1000;

  if (cachedUrl && cachedUrl.expiresAt - cacheRefreshWindowMs > Date.now()) {
    return cachedUrl.url;
  }

  const { data, error } = await supabase.storage
    .from(chatMediaBucket)
    .createSignedUrl(path, signedUrlTtlSeconds);

  if (error) {
    return null;
  }

  signedUrlCache.set(path, {
    expiresAt: Date.now() + signedUrlTtlSeconds * 1000,
    url: data.signedUrl,
  });

  return data.signedUrl;
}

export async function deleteChatMedia(path: string) {
  if (!supabase) {
    return;
  }

  await supabase.storage.from(chatMediaBucket).remove([path]);
  signedUrlCache.delete(path);
}
