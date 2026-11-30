import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Radius } from '@/constants/theme';
import { useRunMode } from '@/context/mode-context';

export interface LandmarkPreset {
  name: string;
  lat: number;
  lng: number;
}

export const PRESET_LANDMARKS: LandmarkPreset[] = [
  { name: 'Nehru Park', lat: 28.5980, lng: 77.1980 },
  { name: 'Lodhi Gardens', lat: 28.5930, lng: 77.2180 },
  { name: 'India Gate', lat: 28.6129, lng: 77.2295 },
  { name: 'Siri Fort', lat: 28.5520, lng: 77.2210 },
  { name: 'Hauz Khas Lake', lat: 28.5494, lng: 77.1997 },
];

interface MapSearchBarProps {
  onSearch: (query: string) => Promise<boolean>;
  onSelectPreset: (lat: number, lng: number, name: string) => void;
  onRecenterGps: () => void;
  currentAddress?: string;
  isGpsActive?: boolean;
  loading?: boolean;
}

export function MapSearchBar({
  onSearch,
  onSelectPreset,
  onRecenterGps,
  currentAddress,
  isGpsActive,
  loading,
}: MapSearchBarProps) {
  const { theme } = useRunMode();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const handleSearchSubmit = async () => {
    if (!query.trim() || searching) return;
    setSearching(true);
    await onSearch(query.trim());
    setSearching(false);
  };

  return (
    <View style={styles.container}>
      {/* Search Input Row */}
      <View style={styles.searchRow}>
        <View style={styles.inputWrapper}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.input}
            placeholder="Search running spot or area..."
            placeholderTextColor="#94A3B8"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} style={styles.clearBtn}>
              <Text style={styles.clearText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={handleSearchSubmit}
          disabled={searching || !query.trim()}
          style={[styles.searchBtn, { backgroundColor: theme.primary }, (!query.trim() || searching) && styles.disabledBtn]}>
          {searching ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.searchBtnText}>Go</Text>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onRecenterGps}
          style={[
            styles.gpsBtn,
            isGpsActive
              ? { backgroundColor: theme.light, borderColor: theme.primary }
              : { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' },
          ]}>
          <Text style={styles.gpsIcon}>🛰️</Text>
        </Pressable>
      </View>

      {/* Address & GPS Status Pill */}
      <View style={styles.statusRow}>
        <View style={styles.locationPill}>
          <Text style={styles.pinIcon}>📍</Text>
          <Text style={styles.addressText} numberOfLines={1}>
            {loading ? 'Locating...' : currentAddress || 'Delhi Center'}
          </Text>
        </View>
        <View
          style={[
            styles.modePill,
            isGpsActive ? styles.gpsActivePill : styles.manualPill,
          ]}>
          <Text style={[styles.modePillText, isGpsActive ? styles.gpsActiveText : styles.manualText]}>
            {isGpsActive ? '● Hardware GPS' : '○ Custom Pin'}
          </Text>
        </View>
      </View>

      {/* Quick Landmark Presets */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.presetsContainer}>
        {PRESET_LANDMARKS.map((preset) => (
          <Pressable
            key={preset.name}
            accessibilityRole="button"
            onPress={() => onSelectPreset(preset.lat, preset.lng, preset.name)}
            style={({ pressed }) => [
              styles.presetChip,
              pressed && styles.presetPressed,
            ]}>
            <Text style={styles.presetText}>🏃 {preset.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    height: 40,
  },
  searchIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 4,
  },
  clearText: {
    fontSize: 14,
    color: '#94A3B8',
  },
  searchBtn: {
    paddingHorizontal: 14,
    height: 40,
    borderRadius: Radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.5,
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  gpsBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsIcon: {
    fontSize: 18,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 8,
  },
  locationPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pinIcon: {
    fontSize: 12,
  },
  addressText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    flexShrink: 1,
  },
  modePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  gpsActivePill: {
    backgroundColor: '#ECFDF5',
  },
  manualPill: {
    backgroundColor: '#F1F5F9',
  },
  modePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  gpsActiveText: {
    color: '#059669',
  },
  manualText: {
    color: '#64748B',
  },
  presetsContainer: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 8,
    paddingBottom: 2,
  },
  presetChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  presetPressed: {
    opacity: 0.7,
  },
  presetText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
});
