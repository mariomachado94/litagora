import Slider from '@react-native-community/slider';
import { Switch, Text, View } from 'react-native';

import {
  maximumRadiusKm,
  minimumRadiusKm,
} from '@/src/lib/profileLocation';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';

type ProfileLocationSettingsCardProps = {
  disabled?: boolean;
  locationEnabled: boolean;
  onLocationEnabledChange: (locationEnabled: boolean) => void;
  onRadiusKmChange: (radiusKm: number) => void;
  radiusKm: number;
};

export function ProfileLocationSettingsCard({
  disabled = false,
  locationEnabled,
  onLocationEnabledChange,
  onRadiusKmChange,
  radiusKm,
}: ProfileLocationSettingsCardProps) {
  return (
    <View style={styles.locationSettingsCard}>
      <View style={styles.locationSettingsHeader}>
        <View style={styles.locationSettingsHeaderText}>
          <Text style={styles.cardLabel}>Location settings</Text>
        </View>
        <Switch
          disabled={disabled}
          onValueChange={onLocationEnabledChange}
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
