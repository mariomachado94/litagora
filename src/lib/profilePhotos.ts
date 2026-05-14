import { File } from 'expo-file-system';

import { supabase } from '@/src/lib/supabase';

const profilePhotosBucket = 'profile-photos';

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
  const contentType = mimeType ?? (extension === 'png' ? 'image/png' : 'image/jpeg');
  const path = `${userId}/avatar-${Date.now()}.${extension}`;
  const file = new File(uri);
  const fileBuffer = await file.arrayBuffer();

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
