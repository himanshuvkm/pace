import { pace as palette } from '@/constants/pace';
import React, { useState, useCallback } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
} from 'react-native';
import * as Location from 'expo-location';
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

  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: initialSpot?.lat || 28.598,
    lng: initialSpot?.lng || 77.198,
  });
  const [spotName, setSpotName] = useState<string>(
    initialSpot?.name || 'Gate 2, Nehru Park'
  );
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
  };

  const handleMapClick = (event: any) => {
    const nativeEvent = event.nativeEvent;
    const clickX = nativeEvent.offsetX ?? 150;
    const clickY = nativeEvent.offsetY ?? 100;

    // Convert pixel click relative to center (300x200 container) into small lat/lng offset
    const dX = (clickX - 150) / 150;
    const dY = (clickY - 100) / 100;

    const newLat = coords.lat - dY * 0.01;
    const newLng = coords.lng + dX * 0.01;

    setCoords({ lat: newLat, lng: newLng });
    void reverseGeocode(newLat, newLng);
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
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.kicker, { color: theme.primary }]}>
                INTERACTIVE SPOT PICKER
              </Text>
              <Text style={styles.title}>Meeting spot</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {/* Web Interactive Vector Map */}
          <View
            style={[styles.webMapContainer, { borderColor: theme.light }]}
            // @ts-ignore
            onPointerDown={handleMapClick}>
            <View style={styles.gridLineH} />
            <View style={styles.gridLineV} />
            <View style={[styles.centerPin, { backgroundColor: theme.primary }]}>
              <Text style={styles.centerPinText}></Text>
            </View>
            <View style={styles.dragHintBadge}>
              <Text style={styles.dragHintText}>
                {geocoding ? 'Reverse geocoding...' : 'Tap to set a meeting spot'}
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
              {geocoding && <ActivityIndicator style={styles.inputSpinner} size="small" color={theme.primary} />}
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
                  ]}>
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
            style={[styles.confirmBtn, { backgroundColor: theme.primary }]}>
            <Text style={styles.confirmBtnText}>Confirm Meeting Spot</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    width: '100%',
    maxWidth: 520,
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
  webMapContainer: {
    height: 200,
    borderRadius: 16,
    backgroundColor: palette.ink,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 2,
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  centerPin: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  centerPinText: {
    fontSize: 20,
  },
  dragHintBadge: {
    position: 'absolute',
    bottom: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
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
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});
