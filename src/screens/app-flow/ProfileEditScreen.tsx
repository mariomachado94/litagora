import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ProfileAvatar } from '@/src/components/ProfileAvatar';
import { supabase } from '@/src/lib/supabase';
import { uploadProfilePhoto } from '@/src/lib/profilePhotos';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { Profile } from '@/src/types/domain';

type ProfileEditScreenProps = {
  onCancel: () => void;
  onProfileSaved: (profile: Profile) => void;
  profile: Profile;
  userId: string;
};

export function ProfileEditScreen({
  onCancel,
  onProfileSaved,
  profile,
  userId,
}: ProfileEditScreenProps) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [age, setAge] = useState(profile.age ? String(profile.age) : '');
  const [bio, setBio] = useState(profile.bio ?? '');
  const [photoUrl, setPhotoUrl] = useState(profile.photo_url);
  const [localPhoto, setLocalPhoto] = useState<{
    mimeType?: string | null;
    uri: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function choosePhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      setErrorMessage('Allow photo access to choose a profile picture.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      mediaTypes: ['images'],
      quality: 0.82,
    });

    if (result.canceled) {
      return;
    }

    const asset = result.assets[0];
    setLocalPhoto({ mimeType: asset.mimeType, uri: asset.uri });
    setPhotoUrl(asset.uri);
    setErrorMessage(null);
  }

  async function saveProfile() {
    if (!supabase) {
      return;
    }

    const normalizedDisplayName = displayName.trim();
    const normalizedBio = bio.trim();
    const normalizedAge = age.trim();
    const parsedAge = normalizedAge ? Number.parseInt(normalizedAge, 10) : null;

    if (normalizedDisplayName.length < 2) {
      setErrorMessage('Display name must be at least 2 characters.');
      return;
    }

    if (normalizedAge && (!parsedAge || parsedAge < 13 || parsedAge > 120)) {
      setErrorMessage('Enter a valid age between 13 and 120.');
      return;
    }

    if (normalizedBio.length > 160) {
      setErrorMessage('Bio must be 160 characters or fewer.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    let nextPhotoUrl = profile.photo_url;

    if (localPhoto) {
      const { errorMessage: uploadError, publicUrl } = await uploadProfilePhoto({
        mimeType: localPhoto.mimeType,
        uri: localPhoto.uri,
        userId,
      });

      if (uploadError) {
        setIsSaving(false);
        setErrorMessage(uploadError);
        return;
      }

      nextPhotoUrl = publicUrl;
    }

    const { data, error } = await supabase
      .from('profiles')
      .update({
        display_name: normalizedDisplayName,
        age: parsedAge,
        bio: normalizedBio || null,
        photo_url: nextPhotoUrl,
      })
      .eq('id', userId)
      .select('id, display_name, age, bio, photo_url')
      .single();

    setIsSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    onProfileSaved(data);
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.insetScrollContentWithTopSpacing}
        keyboardShouldPersistTaps="handled"
        style={styles.shellBody}>
        <View style={styles.profilePhotoEditPanel}>
          {photoUrl ? (
            <Image source={{ uri: photoUrl }} style={styles.largeAvatarImage} />
          ) : (
            <ProfileAvatar profile={profile} size="large" />
          )}
          <Pressable disabled={isSaving} onPress={choosePhoto} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>
              {photoUrl ? 'Change photo' : 'Add photo'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.form}>
          <TextInput
            autoCapitalize="words"
            onChangeText={(value) => {
              setDisplayName(value);
              setErrorMessage(null);
            }}
            placeholder="Display name"
            placeholderTextColor={palette.mutedInk}
            style={styles.input}
            value={displayName}
          />
          <TextInput
            keyboardType="number-pad"
            onChangeText={(value) => {
              setAge(value);
              setErrorMessage(null);
            }}
            placeholder="Age"
            placeholderTextColor={palette.mutedInk}
            style={styles.input}
            value={age}
          />
          <TextInput
            maxLength={160}
            multiline
            onChangeText={(value) => {
              setBio(value);
              setErrorMessage(null);
            }}
            placeholder="Short bio"
            placeholderTextColor={palette.mutedInk}
            style={[styles.input, styles.textArea]}
            value={bio}
          />
        </View>

        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

        <View style={styles.actions}>
          <Pressable
            disabled={isSaving}
            onPress={saveProfile}
            style={[styles.button, isSaving && styles.disabled]}>
            <View style={styles.buttonContent}>
              {isSaving ? <ActivityIndicator color="#ffffff" size="small" /> : null}
              <Text style={styles.buttonText}>Save profile</Text>
            </View>
          </Pressable>
          <Pressable disabled={isSaving} onPress={onCancel} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
