import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { useHeaderHeight } from '@react-navigation/elements';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';

import { ProfileAvatar } from '@/src/components/ProfileAvatar';
import { supabase } from '@/src/lib/supabase';
import { uploadProfilePhoto } from '@/src/lib/profilePhotos';
import { normalizeCompactText } from '@/src/lib/textNormalization';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { Profile } from '@/src/types/domain';

const defaultRadiusKm = 25;
const minimumRadiusKm = 5;
const maximumRadiusKm = 100;
const profileBioCharacterLimit = 160;

type ProfileEditScreenProps = {
  onCancel: () => void;
  onProfileSaved: (profile: Profile) => void;
  profile: Profile;
  userId: string;
};

function roundCoordinate(value: number) {
  return Math.round(value * 100) / 100;
}

function formatLocationLabel(location: Location.LocationGeocodedAddress) {
  const place = location.city ?? location.district ?? location.subregion ?? null;
  const region = location.region ?? location.country ?? null;

  if (place && region && place !== region) {
    return `${place}, ${region}`;
  }

  return place ?? region;
}

export function ProfileEditScreen({
  onCancel,
  onProfileSaved,
  profile,
  userId,
}: ProfileEditScreenProps) {
  const headerHeight = useHeaderHeight();
  const scrollViewRef = useRef<ScrollView | null>(null);
  const formLayoutYRef = useRef(0);
  const bioInputLayoutYRef = useRef(0);
  const bioInputScrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [age, setAge] = useState(profile.age ? String(profile.age) : '');
  const [bio, setBio] = useState(profile.bio ?? '');
  const [photoUrl, setPhotoUrl] = useState(profile.photo_url);
  const [locationLabel, setLocationLabel] = useState(profile.location_label ?? null);
  const [locationEnabled, setLocationEnabled] = useState(profile.location_enabled ?? false);
  const [latitude, setLatitude] = useState(profile.latitude ?? null);
  const [longitude, setLongitude] = useState(profile.longitude ?? null);
  const [radiusKm, setRadiusKm] = useState(profile.radius_km ?? defaultRadiusKm);
  const [localPhoto, setLocalPhoto] = useState<{
    mimeType?: string | null;
    uri: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (bioInputScrollTimeoutRef.current) {
        clearTimeout(bioInputScrollTimeoutRef.current);
      }
    },
    [],
  );

  function scrollBioInputIntoView() {
    if (bioInputScrollTimeoutRef.current) {
      clearTimeout(bioInputScrollTimeoutRef.current);
    }

    bioInputScrollTimeoutRef.current = setTimeout(() => {
      const bioInputScrollY = formLayoutYRef.current + bioInputLayoutYRef.current;

      scrollViewRef.current?.scrollTo({
        animated: true,
        y: Math.max(0, bioInputScrollY - 140),
      });
      bioInputScrollTimeoutRef.current = null;
    }, 250);
  }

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

  async function refreshLocation() {
    const permission = await Location.requestForegroundPermissionsAsync();

    if (!permission.granted) {
      setErrorMessage('Allow location access to find nearby readers.');
      setLocationEnabled(false);
      setLatitude(null);
      setLongitude(null);
      return null;
    }

    let position: Location.LocationObject;

    try {
      position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
    } catch {
      setErrorMessage('Could not get your current location. Try again in a moment.');
      setLocationEnabled(false);
      setLatitude(null);
      setLongitude(null);
      return null;
    }
    const nextCoordinates = {
      latitude: roundCoordinate(position.coords.latitude),
      longitude: roundCoordinate(position.coords.longitude),
    };
    let nextLocationLabel: string | null = null;

    try {
      const locations = await Location.reverseGeocodeAsync(nextCoordinates);
      nextLocationLabel = locations[0] ? formatLocationLabel(locations[0]) : null;
    } catch {
      nextLocationLabel = null;
    }

    setLatitude(nextCoordinates.latitude);
    setLongitude(nextCoordinates.longitude);
    setLocationLabel(nextLocationLabel);
    setErrorMessage(null);
    return { ...nextCoordinates, locationLabel: nextLocationLabel };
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

    if (normalizedAge && (!parsedAge || parsedAge < 13 || parsedAge > 120)) {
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
      const nextCoordinates = await refreshLocation();

      if (!nextCoordinates) {
        return;
      }

      nextLatitude = nextCoordinates.latitude;
      nextLongitude = nextCoordinates.longitude;
      nextLocationLabel = nextCoordinates.locationLabel;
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
        location_enabled: locationEnabled,
        location_label: locationEnabled ? nextLocationLabel : null,
        latitude: locationEnabled ? nextLatitude : null,
        longitude: locationEnabled ? nextLongitude : null,
        radius_km: radiusKm,
      })
      .eq('id', userId)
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
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={headerHeight}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={[
          styles.insetScrollContentWithTopSpacing,
          styles.profileEditKeyboardScrollContent,
        ]}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        ref={scrollViewRef}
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

        <View
          onLayout={(event) => {
            formLayoutYRef.current = event.nativeEvent.layout.y;
          }}
          style={styles.form}>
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
          <View
            onLayout={(event) => {
              bioInputLayoutYRef.current = event.nativeEvent.layout.y;
            }}
            style={styles.characterCountInputShell}>
            <TextInput
              maxLength={profileBioCharacterLimit}
              multiline
              onChangeText={(value) => {
                setBio(value);
                setErrorMessage(null);
              }}
              onFocus={scrollBioInputIntoView}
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

        <View style={styles.locationSettingsCard}>
          <View style={styles.locationSettingsHeader}>
            <View style={styles.locationSettingsHeaderText}>
              <Text style={styles.cardLabel}>Location settings</Text>
            </View>
            <Switch
              disabled={isSaving}
              onValueChange={changeLocationEnabled}
              thumbColor={palette.accentDark}
              trackColor={{ false: '#c8c0b6', true: '#efc1b0' }}
              value={locationEnabled}
            />
          </View>

          <View style={[styles.radiusControl, !locationEnabled && styles.disabled]}>
            <View style={styles.radiusHeader}>
              <Text style={styles.radiusLabel}>Search radius</Text>
              <Text style={styles.radiusValue}>{radiusKm} km</Text>
            </View>
            <Slider
              disabled={!locationEnabled || isSaving}
              maximumTrackTintColor={palette.line}
              maximumValue={maximumRadiusKm}
              minimumTrackTintColor={palette.accentDark}
              minimumValue={minimumRadiusKm}
              onValueChange={(value) => setRadiusKm(Math.round(value))}
              step={1}
              thumbTintColor={palette.accentDark}
              value={radiusKm}
            />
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
          <Pressable disabled={isSaving} onPress={onCancel} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
