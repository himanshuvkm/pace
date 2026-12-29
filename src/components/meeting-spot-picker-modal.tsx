import { StreetMap } from './street-map';
import { pace as palette } from '@/constants/pace';
import React, { useState, useRef, useCallback } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Platform,
  StyleSheet,
  Text,
  KeyboardAvoidingView,
  TextInput,
  View,
  ActivityIndicator,
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Radius } from '@/constants/theme';
import { useRunMode } from '@/context/mode-context';

export interface MeetingSpot {
  name: string;
  lat: number;
  lng: number;
}

interface MeetingSpotPickerModalProps {
  visible: boolean;
  initialSpot?: MeetingSpot;
  onClose: () => void;
  onSelectSpot: (spot: MeetingSpot) => void;
}

export const PRESET_SPOTS: MeetingSpot[] = [
  { name: 'Gate 2, Nehru Park', lat: 28.598, lng: 77.198 },
  { name: 'Main Gate 1, Lodhi Gardens', lat: 28.593, lng: 77.218 },
  { name: 'India Gate Canopy', lat: 28.612, lng: 77.229 },
  { name: 'Siri Fort Sports Entrance', lat: 28.552, lng: 77.221 },
  { name: 'Deer Park Hauz Khas', lat: 28.553, lng: 77.194 },
  { name: 'Swarna Jayanti Park', lat: 28.715, lng: 77.118 },
];

export function MeetingSpotPickerModal({
  visible,
  initialSpot,
  onClose,
  onSelectSpot,
}: MeetingSpotPickerModalProps) {
  const { theme } = useRunMode();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);

  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: initialSpot?.lat || 28.598,
    lng: initialSpot?.lng || 77.198,
  });
  const [spotName, setSpotName] = useState<string>(initialSpot?.name || 'Gate 2, Nehru Park');
  const [geocoding, setGeocoding] = useState<boolean>(false);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    setGeocoding(true);
    try {
      const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (results && results.length > 0) {
        const place = results[0];
        const parts = [
          place.name || place.street,
          place.subregion || place.district || place.city,
        ].filter(Boolean);
        if (parts.length > 0) {
          setSpotName(parts.join(', '));
          return;
        }
      }
      setSpotName(`Spot (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
    } catch {
      setSpotName(`Spot (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
    } finally {
      setGeocoding(false);
    }
  }, []);

  const handleSelectPreset = (spot: MeetingSpot) => {
    setCoords({ lat: spot.lat, lng: spot.lng });
    setSpotName(spot.name);
    mapRef.current?.animateToRegion(
      {
        latitude: spot.lat,
        longitude: spot.lng,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
      },
      500,
    );
  };

  const handleConfirm = () => {
    onSelectSpot({
      name: spotName.trim() || 'Selected Meeting Spot',
      lat: coords.lat,
      lng: coords.lng,
    });
    onClose();
  };

  return (
    <Modal onRequestClose={onClose} visible={visible} animationType="slide" transparent>
      <KeyboardAvoidingView behavior="padding" style={[styles.overlay, { paddingTop: insets.top }]}>
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.card} contentContainerStyle={{ padding: 20 }}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.kicker, { color: theme.primary }]}>INTERACTIVE SPOT PICKER</Text>
              <Text style={styles.title}>Meeting spot</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {/* Map Preview */}
          <View style={styles.mapContainer}>
            {Platform.OS === 'android' ? (
              <StreetMap
                mode="meeting"
                center={[coords.lat, coords.lng]}
                onMove={(lat, lng) => {
                  setCoords({ lat, lng });
                  void reverseGeocode(lat, lng);
                }}
              />
            ) : (
              <MapView
                ref={mapRef}
                style={styles.map}
                initialRegion={{
                  latitude: coords.lat,
                  longitude: coords.lng,
                  latitudeDelta: 0.02,
                  longitudeDelta: 0.02,
                }}
                onPress={(e) => {
                  const { latitude, longitude } = e.nativeEvent.coordinate;
                  setCoords({ lat: latitude, lng: longitude });
                  void reverseGeocode(latitude, longitude);
                }}
              >
                <Marker
                  coordinate={{ latitude: coords.lat, longitude: coords.lng }}
                  draggable
                  onDragEnd={(e) => {
                    const { latitude, longitude } = e.nativeEvent.coordinate;
                    setCoords({ lat: latitude, lng: longitude });
                    void reverseGeocode(latitude, longitude);
                  }}
                >
                  <View style={[styles.markerPin, { backgroundColor: theme.primary }]}>
                    <Text style={styles.markerText}></Text>
                  </View>
                </Marker>
              </MapView>
            )}
            <View style={styles.dragHintBadge}>
              <Text style={styles.dragHintText}>
                {geocoding ? 'Reverse geocoding...' : 'Tap map or drag pin to position'}
              </Text>
            </View>
          </View>

          {/* Spot Name Input */}
          <View style={styles.inputSection}>
            <Text style={styles.inputLabel}>MEETING SPOT NAME</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={spotName}
                onChangeText={setSpotName}
                placeholder="Name this meeting spot..."
                placeholderTextColor="#94A3B8"
              />
              {geocoding && (
                <ActivityIndicator style={styles.inputSpinner} size="small" color={theme.primary} />
              )}
            </View>
            <Text style={styles.coordsText}>
              Coordinates: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </Text>
          </View>

          {/* Quick Presets */}
          <Text style={styles.presetLabel}>POPULAR RUNNING HOTSPOTS</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetScroll}>
            {PRESET_SPOTS.map((preset) => {
              const isSelected = preset.name === spotName;
              return (
                <Pressable
                  key={preset.name}
                  onPress={() => handleSelectPreset(preset)}
                  style={[
                    styles.presetPill,
                    isSelected && { backgroundColor: theme.primary, borderColor: theme.primary },
                  ]}
                >
                  <Text style={[styles.presetPillText, isSelected && styles.selectedPillText]}>
                    {preset.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Confirm Button */}
          <Pressable
            accessibilityRole="button"
            onPress={handleConfirm}
            style={[styles.confirmBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={styles.confirmBtnText}>Confirm Meeting Spot</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    flexGrow: 0,
    maxHeight: '92%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: palette.ink,
    marginTop: 2,
  },
  closeBtn: {
    padding: 8,
  },
  closeBtnText: {
    fontSize: 20,
    color: palette.muted,
    fontWeight: '600',
  },
  mapContainer: {
    height: 220,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: palette.line,
  },
  map: {
    width: '100%',
    height: '100%',
  },
  markerPin: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  markerText: {
    fontSize: 16,
  },
  dragHintBadge: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  dragHintText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  inputSection: {
    marginTop: 14,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: palette.secondary,
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  inputRow: {
    position: 'relative',
    justifyContent: 'center',
  },
  input: {
    backgroundColor: palette.paper,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: palette.ink,
    fontWeight: '600',
  },
  inputSpinner: {
    position: 'absolute',
    right: 12,
  },
  coordsText: {
    fontSize: 11,
    color: palette.muted,
    marginTop: 4,
    fontFamily: 'monospace',
  },
  presetLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: palette.secondary,
    letterSpacing: 0.8,
    marginTop: 14,
    marginBottom: 8,
  },
  presetScroll: {
    flexGrow: 0,
    marginBottom: 16,
  },
  presetPill: {
    backgroundColor: palette.paper,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.button,
    marginRight: 8,
    borderWidth: 1,
    borderColor: palette.line,
  },
  presetPillText: {
    fontSize: 13,
    color: palette.secondary,
    fontWeight: '600',
  },
  selectedPillText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  confirmBtn: {
    paddingVertical: 14,
    borderRadius: Radius.button,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});
