import { useRef, useState } from 'react';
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

import { ProfileLocationSettingsCard } from '@/src/components/ProfileLocationSettingsCard';
import { ProfilePhotoCard } from '@/src/components/ProfilePhotoCard';
import { Screen } from '@/src/components/Screen';
import {
  defaultRadiusKm,
  requestCurrentProfileLocation,
} from '@/src/lib/profileLocation';
import {
  LocalProfilePhoto,
  pickProfilePhoto,
  uploadProfilePhoto,
} from '@/src/lib/profilePhotos';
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
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [locationLabel, setLocationLabel] = useState<string | null>(null);
  const [locationEnabled, setLocationEnabled] = useState(false);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [radiusKm, setRadiusKm] = useState(defaultRadiusKm);
  const [localPhoto, setLocalPhoto] = useState<LocalProfilePhoto | null>(null);
  const [isRefreshingLocation, setIsRefreshingLocation] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const ageInputRef = useRef<TextInput>(null);
  const bioInputRef = useRef<TextInput>(null);

  async function choosePhoto() {
    const result = await pickProfilePhoto();

    if (result.errorMessage) {
      setErrorMessage(result.errorMessage);
      return;
    }

    if (!result.photo) {
      return;
    }

    setLocalPhoto(result.photo);
    setPhotoUrl(result.photo.uri);
    setErrorMessage(null);
  }

  async function refreshLocation() {
    setIsRefreshingLocation(true);
    try {
      const result = await requestCurrentProfileLocation();

      if (result.errorMessage || !result.location) {
        setErrorMessage(result.errorMessage);
        setLocationEnabled(false);
        setLatitude(null);
        setLongitude(null);
        setLocationLabel(null);
        return null;
      }

      setLatitude(result.location.latitude);
      setLongitude(result.location.longitude);
      setLocationLabel(result.location.locationLabel);
      setErrorMessage(null);
      return result.location;
    } catch {
      setErrorMessage('Could not get your current location. Try again in a moment.');
      setLocationEnabled(false);
      setLatitude(null);
      setLongitude(null);
      setLocationLabel(null);
      return null;
    } finally {
      setIsRefreshingLocation(false);
    }
  }

  async function changeLocationEnabled(nextLocationEnabled: boolean) {
    if (!nextLocationEnabled) {
      setLocationEnabled(false);
      setLatitude(null);
      setLongitude(null);
      setLocationLabel(null);
      setErrorMessage(null);
      return;
    }

    setLocationEnabled(true);
    await refreshLocation();
  }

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

    if (!normalizedAge) {
      setErrorMessage('Enter your age.');
      return;
    }

    if (!parsedAge || parsedAge < 13 || parsedAge > 120) {
      setErrorMessage('Enter a valid age between 13 and 120.');
      return;
    }

    if (normalizedBio.length > profileBioCharacterLimit) {
      setErrorMessage(`Bio must be ${profileBioCharacterLimit} characters or fewer.`);
      return;
    }

    let nextLatitude = latitude;
    let nextLongitude = longitude;
    let nextLocationLabel = locationLabel;

    if (locationEnabled && (nextLatitude === null || nextLongitude === null)) {
      const nextLocation = await refreshLocation();

      if (!nextLocation) {
        return;
      }

      nextLatitude = nextLocation.latitude;
      nextLongitude = nextLocation.longitude;
      nextLocationLabel = nextLocation.locationLabel;
    }

    setIsSaving(true);
    setErrorMessage(null);

    let nextPhotoUrl: string | null = null;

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
      .upsert(
        {
          id: userId,
          display_name: normalizedDisplayName,
          age: parsedAge,
          bio: normalizedBio || null,
          photo_url: nextPhotoUrl,
          location_enabled: locationEnabled,
          location_label: locationEnabled ? nextLocationLabel : null,
          latitude: locationEnabled ? nextLatitude : null,
          longitude: locationEnabled ? nextLongitude : null,
          radius_km: radiusKm,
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
    <Screen style={styles.onboardingFlowContainer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.shellBody}>
        <ScrollView
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentContainerStyle={styles.insetScrollContentWithTopSpacing}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          style={styles.shellBody}>
          <Text style={styles.kicker}>Profile setup</Text>
          <Text style={styles.title}>Show readers who you are</Text>
          <Text style={styles.body}>Signed in as {email}</Text>

          <ProfilePhotoCard
            disabled={isSaving}
            onPress={choosePhoto}
            photoUrl={photoUrl}
            profile={null}
          />

          <View style={styles.form}>
            <TextInput
              autoCapitalize="words"
              blurOnSubmit={false}
              onChangeText={(value) => {
                setDisplayName(value);
                setErrorMessage(null);
              }}
              onSubmitEditing={() => ageInputRef.current?.focus()}
              placeholder="Display name"
              placeholderTextColor={palette.mutedInk}
              returnKeyType="next"
              style={styles.input}
              value={displayName}
            />
            <TextInput
              blurOnSubmit={false}
              keyboardType="number-pad"
              onChangeText={(value) => {
                setAge(value);
                setErrorMessage(null);
              }}
              onSubmitEditing={() => bioInputRef.current?.focus()}
              placeholder="Age"
              placeholderTextColor={palette.mutedInk}
              ref={ageInputRef}
              returnKeyType="next"
              style={styles.input}
              value={age}
            />
            <View style={styles.characterCountInputShell}>
              <TextInput
                blurOnSubmit
                maxLength={profileBioCharacterLimit}
                multiline
                onChangeText={(value) => {
                  setBio(value);
                  setErrorMessage(null);
                }}
                placeholder="Short bio"
                placeholderTextColor={palette.mutedInk}
                ref={bioInputRef}
                returnKeyType="done"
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

          <Text style={styles.body}>Enable location settings to discover readers nearby</Text>
          <ProfileLocationSettingsCard
            disabled={isSaving}
            isRefreshingLocation={isRefreshingLocation}
            locationEnabled={locationEnabled}
            locationLabel={locationLabel}
            onLocationEnabledChange={changeLocationEnabled}
            onRadiusKmChange={setRadiusKm}
            onRefreshLocation={() => {
              void refreshLocation();
            }}
            radiusKm={radiusKm}
          />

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
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
