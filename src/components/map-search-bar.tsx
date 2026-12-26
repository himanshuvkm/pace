import { pace as palette } from '@/constants/pace';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Radius } from '@/constants/theme';
import { useRunMode } from '@/context/mode-context';

interface MapSearchBarProps {
  onSearch: (query: string) => Promise<boolean>;
  error?: string | null;
  onRecenterGps: () => void;
  currentAddress?: string;
  isGpsActive?: boolean;
  loading?: boolean;
}

export function MapSearchBar({
  onSearch,
  error,
  onRecenterGps,
  currentAddress,
  isGpsActive,
  loading,
}: MapSearchBarProps) {
  const { theme } = useRunMode();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const handleSearchSubmit = async () => {
    if (!query.trim() || loading || searching) return;
    setSearching(true);
    try {
      if (await onSearch(query.trim())) setExpanded(false);
    } finally {
      setSearching(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.statusRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Use current location"
          disabled={loading}
          onPress={() => {
            setExpanded(false);
            onRecenterGps();
          }}
          style={({ pressed }) => [styles.gpsBtn, { backgroundColor: theme.light }, pressed && styles.disabledBtn]}>
          {loading && !searching ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <Image source={require('../../assets/images/pace/gps.png')} style={styles.icon} tintColor={theme.primary} />
          )}
          <Text style={[styles.action, { color: theme.primary }]}>
            {loading && !searching ? 'Locating…' : 'Use current location'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(!expanded)}
          style={styles.toggle}>
          <Text style={styles.action}>{expanded ? 'Close' : 'Search'}</Text>
        </Pressable>
      </View>
      <Text numberOfLines={1} style={styles.addressText}>
        {isGpsActive ? 'GPS · ' : ''}{currentAddress}
      </Text>
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {expanded && (
        <View style={styles.searchRow}>
          <View style={styles.inputWrapper}>
            <Image source={require('../../assets/images/pace/search.png')} style={styles.icon} />
            <TextInput
              style={styles.input}
              autoFocus
              placeholder="Search an area"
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
            disabled={loading || searching || !query.trim()}
            style={[
              styles.searchBtn,
              { backgroundColor: theme.primary },
              (!query.trim() || searching) && styles.disabledBtn,
            ]}
          >
            {searching ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.searchBtnText}>Go</Text>
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 18,
    padding: 10,
    gap: 8,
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
    backgroundColor: palette.paper,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.line,
    paddingHorizontal: 10,
    height: 44,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: palette.ink,
    paddingVertical: 0,
    paddingLeft: 8,
  },
  clearBtn: {
    padding: 4,
  },
  clearText: {
    fontSize: 14,
    color: palette.muted,
  },
  searchBtn: {
    paddingHorizontal: 14,
    height: 44,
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
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    borderRadius: Radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  toggle: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 18, height: 18 },
  addressText: { fontSize: 13, color: palette.secondary, paddingHorizontal: 6 },
  action: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: palette.ink },
  error: { color: '#B42318', paddingHorizontal: 6, fontSize: 13 },
});
