import * as Location from 'expo-location';
import { Alert, Linking, Platform } from 'react-native';

export const defaultRadiusKm = 25;
export const minimumRadiusKm = 5;
export const maximumRadiusKm = 100;

export type ProfileLocationSnapshot = {
  latitude: number;
  locationLabel: string | null;
  longitude: number;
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

export async function requestCurrentProfileLocation(): Promise<{
  errorMessage: string | null;
  location: ProfileLocationSnapshot | null;
}> {
  let permission = await Location.getForegroundPermissionsAsync();

  if (!permission.granted) {
    if (permission.canAskAgain) {
      permission = await Location.requestForegroundPermissionsAsync();
    }
  }

  if (!permission.granted) {
    if (!permission.canAskAgain) {
      const errorMessage = 'Location access is turned off. Enable location access in Settings to find nearby readers.';

      if (Platform.OS !== 'web') {
        Alert.alert('Location access needed', errorMessage, [
          { style: 'cancel', text: 'Cancel' },
          { onPress: () => Linking.openSettings(), text: 'Open Settings' },
        ]);
      }

      return {
        errorMessage,
        location: null,
      };
    }

    return {
      errorMessage: 'Allow location access to find nearby readers.',
      location: null,
    };
  }

  let position: Location.LocationObject;

  try {
    position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
  } catch {
    return {
      errorMessage: 'Could not get your current location. Try again in a moment.',
      location: null,
    };
  }

  const coordinates = {
    latitude: roundCoordinate(position.coords.latitude),
    longitude: roundCoordinate(position.coords.longitude),
  };
  let locationLabel: string | null = null;

  try {
    const locations = await Location.reverseGeocodeAsync(coordinates);
    locationLabel = locations[0] ? formatLocationLabel(locations[0]) : null;
  } catch {
    locationLabel = null;
  }

  return {
    errorMessage: null,
    location: { ...coordinates, locationLabel },
  };
}
