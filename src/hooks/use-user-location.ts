import { useEffect, useRef, useState, useCallback } from 'react';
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
    lat: user?.last_lat ?? DEFAULT_COORDS.lat,
    lng: user?.last_lng ?? DEFAULT_COORDS.lng,
  }));
  const [addressName, setAddressName] = useState(() => user?.last_lat != null && user?.last_lng != null ? 'Saved location' : 'New Delhi, India');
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

  // A newer selection wins even if an earlier GPS lookup finishes later.
  const request = useRef<AbortController | null>(null);
  const beginRequest = useCallback(() => {
    request.current?.abort();
    request.current = new AbortController();
    return request.current.signal;
  }, []);
  const locate = useCallback(async () => {
    const signal = beginRequest();
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (signal.aborted) return;
      if (status !== 'granted') {
        setErrorMsg('Allow location access in settings or choose a point on the map.');
        setIsGpsActive(false);
        return;
      }
      const { coords: position } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (signal.aborted) return;
      const { latitude: lat, longitude: lng } = position;
      setCoords({ lat, lng });
      setIsGpsActive(true);
      void syncLocationToBackend(lat, lng);
      const address = await resolveAddress(lat, lng);
      if (!signal.aborted) setAddressName(address);
      return { lat, lng };
    } catch {
      if (signal.aborted) return;
      setErrorMsg('Couldn’t locate you. Check location services and try again.');
      setIsGpsActive(false);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [beginRequest, resolveAddress, syncLocationToBackend]);

  const refreshLocation = useCallback(() => {
    setLoading(true);
    setErrorMsg(null);
    return locate();
  }, [locate]);

  useEffect(() => {
    const timer = setTimeout(() => void locate(), 0);
    return () => {
      clearTimeout(timer);
      request.current?.abort();
    };
  }, [locate]);

  const setManualLocation = useCallback(
    async (lat: number, lng: number, customName?: string) => {
      const signal = beginRequest();
      setLoading(false);
      setErrorMsg(null);
      setCoords({ lat, lng });
      setIsGpsActive(false);
      void syncLocationToBackend(lat, lng);
      const address = customName || await resolveAddress(lat, lng);
      if (!signal.aborted) setAddressName(address);
    },
    [beginRequest, resolveAddress, syncLocationToBackend]
  );

  // Search by query string (geocoding)
  const searchLocation = useCallback(
    async (queryText: string): Promise<boolean> => {
      if (!queryText.trim()) return false;
      const signal = beginRequest();
      setLoading(true);
      setErrorMsg(null);
      try {
        const results = await Location.geocodeAsync(queryText);
        if (signal.aborted) return false;
        if (results && results.length > 0) {
          const { latitude, longitude } = results[0];
          await setManualLocation(latitude, longitude, queryText);
          return true;
        } else {
          setErrorMsg(`Location "${queryText}" not found.`);
        }
      } catch {
        if (!signal.aborted) setErrorMsg("Couldn’t find that area. Try another name.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
      return false;
    },
    [beginRequest, setManualLocation]
  );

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
