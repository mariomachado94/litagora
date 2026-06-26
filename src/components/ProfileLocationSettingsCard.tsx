import Slider from '@react-native-community/slider';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, Switch, Text, View } from 'react-native';

import {
  maximumRadiusKm,
  minimumRadiusKm,
} from '@/src/lib/profileLocation';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';

type ProfileLocationSettingsCardProps = {
  disabled?: boolean;
  isRefreshingLocation: boolean;
  locationEnabled: boolean;
  locationLabel: string | null;
  onLocationEnabledChange: (locationEnabled: boolean) => void;
  onRadiusKmChange: (radiusKm: number) => void;
  onRefreshLocation: () => void;
  radiusKm: number;
};

export function ProfileLocationSettingsCard({
  disabled = false,
  isRefreshingLocation,
  locationEnabled,
  locationLabel,
  onLocationEnabledChange,
  onRadiusKmChange,
  onRefreshLocation,
  radiusKm,
}: ProfileLocationSettingsCardProps) {
  const isRefreshDisabled = disabled || !locationEnabled || isRefreshingLocation;

  return (
    <View style={styles.locationSettingsCard}>
      <View style={styles.locationSettingsHeader}>
        <View style={styles.locationSettingsHeaderText}>
          <Text style={styles.cardLabel}>Location settings</Text>
        </View>
        <Switch
          disabled={disabled || isRefreshingLocation}
          onValueChange={onLocationEnabledChange}
          thumbColor={palette.accentDark}
          trackColor={{ false: '#c8c0b6', true: '#efc1b0' }}
          value={locationEnabled}
        />
      </View>

      {locationEnabled ? (
        <View style={styles.currentLocationPanel}>
          <View style={styles.currentLocationTextGroup}>
            <Ionicons color={palette.accentDark} name="location-outline" size={17} />
            <Text numberOfLines={2} style={styles.currentLocationTitle}>
              {locationLabel ?? 'Location name unavailable'}
            </Text>
          </View>
          <Pressable
            disabled={isRefreshDisabled}
            onPress={onRefreshLocation}
            style={[styles.locationRefreshButton, isRefreshDisabled && styles.disabled]}>
            <View style={styles.buttonContent}>
              {isRefreshingLocation ? (
                <ActivityIndicator color={palette.accentDark} size="small" />
              ) : null}
              <Text style={styles.locationRefreshButtonText}>Refresh location</Text>
            </View>
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.radiusControl, !locationEnabled && styles.disabled]}>
        <View style={styles.radiusHeader}>
          <Text style={styles.radiusLabel}>Search radius</Text>
          <Text style={styles.radiusValue}>{radiusKm} km</Text>
        </View>
        <Slider
          disabled={!locationEnabled || disabled}
          maximumTrackTintColor={palette.line}
          maximumValue={maximumRadiusKm}
          minimumTrackTintColor={palette.accentDark}
          minimumValue={minimumRadiusKm}
          onValueChange={(value) => onRadiusKmChange(Math.round(value))}
          step={1}
          thumbTintColor={palette.accentDark}
          value={radiusKm}
        />
      </View>
    </View>
  );
}
