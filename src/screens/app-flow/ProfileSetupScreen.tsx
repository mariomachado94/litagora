import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Screen } from '@/src/components/Screen';
import { supabase } from '@/src/lib/supabase';
import { normalizeCompactText } from '@/src/lib/textNormalization';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { Profile } from '@/src/types/domain';

const profileBioCharacterLimit = 160;

type ProfileSetupScreenProps = {
  email: string;
  userId: string;
  onProfileSaved: (profile: Profile) => void;
  onSignOut: () => void;
};

export function ProfileSetupScreen({
  email,
  userId,
  onProfileSaved,
  onSignOut,
}: ProfileSetupScreenProps) {
  const [displayName, setDisplayName] = useState('');
  const [age, setAge] = useState('');
  const [bio, setBio] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function saveProfile() {
    if (!supabase) {
      return;
    }

    const normalizedDisplayName = displayName.trim();
    const normalizedBio = normalizeCompactText(bio);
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

    if (normalizedBio.length > profileBioCharacterLimit) {
      setErrorMessage(`Bio must be ${profileBioCharacterLimit} characters or fewer.`);
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          display_name: normalizedDisplayName,
          age: parsedAge,
          bio: normalizedBio || null,
        },
        { onConflict: 'id' },
      )
      .select(
        'id, display_name, age, bio, photo_url, location_label, location_enabled, latitude, longitude, radius_km',
      )
      .single();

    setIsSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    onProfileSaved(data);
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.content}>
        <Text style={styles.kicker}>Profile setup</Text>
        <Text style={styles.title}>Tell readers who you are.</Text>
        <Text style={styles.body}>Signed in as {email}</Text>

        <View style={styles.form}>
          <TextInput
            autoCapitalize="words"
            onChangeText={(value) => {
              setDisplayName(value);
              setErrorMessage(null);
            }}
            placeholder="Display name"
            placeholderTextColor={palette.mutedInk}
            returnKeyType="next"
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
          <View style={styles.characterCountInputShell}>
            <TextInput
              maxLength={profileBioCharacterLimit}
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
            <View pointerEvents="none" style={styles.inputCharacterCountOverlay}>
              <Text style={styles.inputCharacterCountText}>
                {profileBioCharacterLimit - bio.length}
              </Text>
            </View>
          </View>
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
          <Pressable disabled={isSaving} onPress={onSignOut} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Sign out</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
