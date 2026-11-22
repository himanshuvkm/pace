import { useEffect, useState, useCallback } from 'react';
import * as Location from 'expo-location';
import { useAuth } from '@/context/auth-context';
import { apiClient } from '@/api/client';

export interface UserCoordinates {
  lat: number;
  lng: number;
}

const DEFAULT_COORDS: UserCoordinates = {
  lat: 28.6139,
  lng: 77.2090, // Central Delhi
};

export function useUserLocation() {
  const { user } = useAuth();
  const [coords, setCoords] = useState<UserCoordinates>(() => ({
    lat: user?.last_lat || DEFAULT_COORDS.lat,
    lng: user?.last_lng || DEFAULT_COORDS.lng,
  }));
  const [addressName, setAddressName] = useState<string>('New Delhi, India');
  const [isGpsActive, setIsGpsActive] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reverse geocoding helper
  const resolveAddress = useCallback(async (lat: number, lng: number): Promise<string> => {
    try {
      const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (results && results.length > 0) {
        const place = results[0];
        const parts = [
          place.name || place.street,
          place.subregion || place.district || place.city,
          place.region,
        ].filter(Boolean);
        if (parts.length > 0) {
          return parts.join(', ');
        }
      }
    } catch {
      // Fallback
    }
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }, []);

  // Sync coordinates to backend profile
  const syncLocationToBackend = useCallback(async (lat: number, lng: number) => {
    try {
      await apiClient('/api/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({ last_lat: lat, last_lng: lng }),
      });
    } catch {
      // Silent error: offline or unauthenticated
    }
  }, []);

  // Request GPS and get current location
  const refreshLocation = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setErrorMsg('GPS permission not granted; using current coordinates.');
        setIsGpsActive(false);
        const resolved = await resolveAddress(coords.lat, coords.lng);
        setAddressName(resolved);
        setLoading(false);
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const newLat = position.coords.latitude;
      const newLng = position.coords.longitude;
      setCoords({ lat: newLat, lng: newLng });
      setIsGpsActive(true);

      const resolved = await resolveAddress(newLat, newLng);
      setAddressName(resolved);

      void syncLocationToBackend(newLat, newLng);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not acquire GPS position.');
      setIsGpsActive(false);
      const resolved = await resolveAddress(coords.lat, coords.lng);
      setAddressName(resolved);
    } finally {
      setLoading(false);
    }
  }, [coords.lat, coords.lng, resolveAddress, syncLocationToBackend]);

  // Set manual location (pin drag or landmark selection)
  const setManualLocation = useCallback(
    async (lat: number, lng: number, customName?: string) => {
      setCoords({ lat, lng });
      setIsGpsActive(false);
      if (customName) {
        setAddressName(customName);
      } else {
        const resolved = await resolveAddress(lat, lng);
        setAddressName(resolved);
      }
      void syncLocationToBackend(lat, lng);
    },
    [resolveAddress, syncLocationToBackend]
  );

  // Search by query string (geocoding)
  const searchLocation = useCallback(
    async (queryText: string): Promise<boolean> => {
      if (!queryText.trim()) return false;
      setLoading(true);
      setErrorMsg(null);
      try {
        const results = await Location.geocodeAsync(queryText);
        if (results && results.length > 0) {
          const { latitude, longitude } = results[0];
          await setManualLocation(latitude, longitude, queryText);
          setLoading(false);
          return true;
        } else {
          setErrorMsg(`Location "${queryText}" not found.`);
        }
      } catch {
        setErrorMsg(`Failed to geocode "${queryText}".`);
      } finally {
        setLoading(false);
      }
      return false;
    },
    [setManualLocation]
  );

  useEffect(() => {
    let active = true;
    async function initLocation() {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!active) return;
        if (status !== 'granted') {
          setErrorMsg('GPS permission not granted; using current coordinates.');
          setIsGpsActive(false);
          const resolved = await resolveAddress(coords.lat, coords.lng);
          if (active) setAddressName(resolved);
          return;
        }

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!active) return;

        const newLat = position.coords.latitude;
        const newLng = position.coords.longitude;
        setCoords({ lat: newLat, lng: newLng });
        setIsGpsActive(true);

        const resolved = await resolveAddress(newLat, newLng);
        if (active) {
          setAddressName(resolved);
          void syncLocationToBackend(newLat, newLng);
        }
      } catch (err: any) {
        if (!active) return;
        setErrorMsg(err?.message || 'Could not acquire GPS position.');
        setIsGpsActive(false);
        const resolved = await resolveAddress(coords.lat, coords.lng);
        if (active) setAddressName(resolved);
      } finally {
        if (active) setLoading(false);
      }
    }

    void initLocation();
    return () => {
      active = false;
    };
  }, [coords.lat, coords.lng, resolveAddress, syncLocationToBackend]);

  return {
    coords,
    addressName,
    isGpsActive,
    loading,
    errorMsg,
    refreshLocation,
    setManualLocation,
    searchLocation,
  };
}
