import {clockTime} from '@/components/runner-card';
import { night, pace as palette } from '@/constants/pace';
import { cardSurface } from '@/constants/card-surface';
import React, { useCallback, useState } from 'react';
import { Image } from 'expo-image';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  KeyboardAvoidingView,
  TextInput,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { TabHeader } from '@/components/tab-header';
import { Radius } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useRunMode } from '@/context/mode-context';
import { apiClient, resolveAssetUrl } from '@/api/client';
import { CafeVoucher } from '@/types/run';
import type { SafetyTimer } from '@/types/safety';
import { SafetyBeaconModal } from '@/components/safety-beacon-modal';
import { QrVoucherCard } from '@/components/qr-voucher-card';
import { StravaConnectCard } from '@/components/strava-connect-card';

export default function ProfileScreen() {
  const { user, logout, refreshUser } = useAuth();
  const { colors, theme } = useRunMode();
  const styles=colors===palette?lightStyles:darkStyles;

  const [emergencyPhone, setEmergencyPhone] = useState(user?.emergency_contact || '');
  const [savingContact, setSavingContact] = useState(false);
  const [contactSaved, setContactSaved] = useState(false);
  const [beaconModalVisible, setBeaconModalVisible] = useState(false);

  const [syncingLocation, setSyncingLocation] = useState(false);
  const [locationStatus, setLocationStatus] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState<string | null>(null);
  const [vouchers, setVouchers] = useState<CafeVoucher[]>([]);
  const [activeTimer, setActiveTimer] = useState<SafetyTimer | null>(null);

  const fetchVouchers = useCallback(async () => {
    try {
      const res = await apiClient<{ vouchers: CafeVoucher[] }>('/api/runs/vouchers');
      setVouchers(res.vouchers || []);
    } catch {
      // Ignore transient errors
    }
  }, []);

  const fetchActiveTimer = useCallback(async () => {
    try {
      const res = await apiClient<{ timer: SafetyTimer | null }>('/api/safety/timers/active');
      setActiveTimer(res.timer);
    } catch {
      // Ignore transient errors
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchVouchers();
      void fetchActiveTimer();
    }, [fetchVouchers, fetchActiveTimer])
  );

  const modeDisplay = 'Run partner';

  const handleSyncLocation = async () => {
    setSyncingLocation(true);
    setLocationStatus(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationStatus('Location permission denied');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      await apiClient('/api/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          last_lat: pos.coords.latitude,
          last_lng: pos.coords.longitude,
        }),
      });
      await refreshUser();
      setLocationStatus('✓ GPS coordinates updated!');
      setTimeout(() => setLocationStatus(null), 3000);
    } catch (err: any) {
      setLocationStatus(err?.message || 'Sync failed');
    } finally {
      setSyncingLocation(false);
    }
  };

  const uploadPickedAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setUploadingAvatar(true);
    setAvatarStatus(null);
    try {
      if (asset.base64) {
        await apiClient('/api/users/avatar', {
          method: 'POST',
          body: JSON.stringify({
            image_base64: asset.base64,
            mime_type: asset.mimeType || 'image/jpeg',
          }),
        });
      } else {
        const formData = new FormData();
        formData.append('avatar', {
          uri: asset.uri,
          name: asset.fileName || 'avatar.jpg',
          type: asset.mimeType || 'image/jpeg',
        } as unknown as Blob);
        await apiClient('/api/users/avatar', {
          method: 'POST',
          body: formData,
        });
      }
      await refreshUser();
      setAvatarStatus('✓ Profile photo updated!');
      setTimeout(() => setAvatarStatus(null), 3000);
    } catch (err: any) {
      setAvatarStatus(err?.message || 'Photo upload failed');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePickFromGallery = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setAvatarStatus('Photo library permission is required to upload an avatar.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
      base64: true,
    });
    if (!result.canceled && result.assets?.[0]) {
      await uploadPickedAsset(result.assets[0]);
    }
  };

  const handleTakePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setAvatarStatus('Camera permission is required to take a profile photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
      base64: true,
    });
    if (!result.canceled && result.assets?.[0]) {
      await uploadPickedAsset(result.assets[0]);
    }
  };

  const handleAvatarPress = () => {
    if (Platform.OS === 'web') {
      void handlePickFromGallery();
      return;
    }
    Alert.alert('Update Profile Photo', 'Choose a source for your athletic passport photo', [
      { text: 'Take Photo', onPress: () => void handleTakePhoto() },
      { text: 'Choose from Gallery', onPress: () => void handlePickFromGallery() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const avatarUri = resolveAssetUrl(user?.avatar_thumbnail_url || user?.avatar_url);

  const handleSaveEmergencyContact = async () => {
    setSavingContact(true);
    setContactSaved(false);
    try {
      await apiClient('/api/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({ emergency_contact: emergencyPhone }),
      });
      await refreshUser();
      setContactSaved(true);
      setTimeout(() => setContactSaved(false), 3000);
    } catch {
      // Handle error
    } finally {
      setSavingContact(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.page}>
      <TabHeader title="Profile">
        <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)")} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: colors.accent, fontWeight: "600" }}>‹ Back</Text>
        </Pressable>
      </TabHeader>
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.page} contentContainerStyle={styles.content}>

      {/* Main Profile Card */}
      <View style={styles.card}>
        <View style={styles.profileHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Update profile photo"
            onPress={handleAvatarPress}
            disabled={uploadingAvatar}
            style={styles.avatarBtn}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: theme.light }]}>
                <Text style={[styles.initial, { color: theme.primary }]}>
                  {user?.name?.[0]?.toUpperCase() ?? 'P'}
                </Text>
              </View>
            )}
            <View style={[styles.avatarEditBadge, { backgroundColor: theme.primary }]}>
              {uploadingAvatar ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.avatarEditIcon}>＋</Text>
              )}
            </View>
          </Pressable>
          <View style={styles.profileCopy}>
            <Text style={styles.name}>{user?.name ?? 'Runner'}</Text>
            {user?.strava_verified ? (
              <View style={styles.stravaVerifiedPill}>
                <Text style={styles.stravaVerifiedText}>✓ Verified Strava Athlete</Text>
              </View>
            ) : null}
            <Text style={styles.email}>{user?.email}</Text>
            <Text style={styles.streakText}>
              {user?.streak_count || 1}-day streak • {user?.reputation_score ?? 100} rep • {user?.total_runs_completed ?? 0} runs
            </Text>
          </View>
        </View>
        {avatarStatus ? (
          <Text style={[styles.contactSavedText, { marginTop: 8 }]}>{avatarStatus}</Text>
        ) : null}

        <View style={[styles.modeBadge, { backgroundColor: theme.light, borderColor: theme.primary }]}>
          <Text style={[styles.modeBadgeText, { color: theme.primary }]}>{modeDisplay}</Text>
        </View>

        {/* Stats Grid */}
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>PACE</Text>
            <Text style={styles.statValue}>{clockTime(Math.round((user?.pace_min_per_km??5.5)*60))} min/km</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statLabel}>DISTANCE</Text>
            <Text style={styles.statValue}>{user?.preferred_distance_km ?? '5.0'} km</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statLabel}>TIME</Text>
            <Text style={styles.statValue}>{user?.preferred_time_slot ?? 'morning'}</Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>NEXT MILESTONE</Text>
        <Text style={styles.email}>{(user?.total_runs_completed??0)%10} of 10 runs toward your next ten-run milestone</Text>
        <View style={{height:6,borderRadius:4,backgroundColor:colors.surface,marginVertical:12}}><View style={{height:6,borderRadius:4,width:`${((user?.total_runs_completed??0)%10)*10}%`,backgroundColor:colors.accent}}/></View>
        {user?.running_vibe?.length ? (
          <View style={styles.vibes}>
            <Text style={styles.sectionLabel}>RUN STYLE</Text>
            <View style={styles.vibeChips}>
              {user.running_vibe.map((v, i) => (
                <View key={i} style={styles.vibeChip}>
                  <Text style={styles.vibeChipText}>{v}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        {/* Endorsements Earned */}
        {user?.endorsement_counts && Object.keys(user.endorsement_counts).length > 0 ? (
          <View style={styles.vibes}>
            <Text style={styles.sectionLabel}>PARTNER ENDORSEMENTS</Text>
            <View style={styles.vibeChips}>
              {Object.entries(user.endorsement_counts).map(([key, count]) => (
                <View key={key} style={[styles.vibeChip, { backgroundColor: theme.light }]}>
                  <Text style={[styles.vibeChipText, { color: theme.primary }]}>
                    #{key} ×{count}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>

      {/* Post-Run Cafe Perks Vouchers */}
      {vouchers.length > 0 ? (
        <View style={styles.perksSection}>
          <Text style={styles.perksKicker}>CAFÉ REWARDS ({vouchers.length})</Text>
          {vouchers.map((voucher) => (
            <QrVoucherCard
              key={voucher.id}
              voucher={voucher}
              onRedeemed={(updated) =>
                setVouchers((prev) => prev.map((v) => (v.id === updated.id ? updated : v)))
              }
            />
          ))}
        </View>
      ) : null}

      {/* Strava OAuth & Telemetry Sync */}
      <StravaConnectCard />

      {/* Live Geolocation Card */}
      <View style={[styles.card, { marginTop: 16 }]}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionLabel}>LOCATION</Text>
          <Pressable
            accessibilityRole="button"
            onPress={handleSyncLocation}
            disabled={syncingLocation}
            style={[styles.syncGpsBtn, { borderColor: theme.primary }]}>
            {syncingLocation ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Text style={[styles.syncGpsText, { color: theme.primary }]}>Update GPS</Text>
            )}
          </Pressable>
        </View>
        <Text style={styles.geoCoordsText}>
          Coordinates: {user?.last_lat ? Number(user.last_lat).toFixed(4) : '28.6139'}° N,{' '}
          {user?.last_lng ? Number(user.last_lng).toFixed(4) : '77.2090'}° E
        </Text>
        <Text style={styles.geoHelpText}>
          Your location determines which pace partners appear within your hyper-local search radius.
        </Text>
        {locationStatus ? (
          <Text style={[styles.contactSavedText, { marginTop: 6 }]}>{locationStatus}</Text>
        ) : null}
      </View>

      {/* Safety Beacon Section */}
      <View style={styles.safetyCard}>
        <View style={styles.safetyHeader}>
          <Text style={styles.safetyIcon}></Text>
          <View style={styles.safetyCopy}>
            <Text style={styles.safetyTitle}>Safety center</Text>
            <Text style={styles.safetySubtitle}>
              Save a trusted contact for calls and safety messages. Open the beacon during a run to set a check-in timer.
            </Text>
          </View>
        </View>

        <View style={styles.contactInputRow}>
          <TextInput
            style={styles.contactInput}
            value={emergencyPhone}
            onChangeText={setEmergencyPhone}
            placeholder="Emergency contact phone..."
            placeholderTextColor="#94A3B8"
            keyboardType="phone-pad"
          />
          <Pressable
            accessibilityRole="button"
            onPress={handleSaveEmergencyContact}
            disabled={savingContact}
            style={[styles.saveContactBtn, { backgroundColor: theme.primary }]}>
            {savingContact ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.saveContactText}>Save</Text>
            )}
          </Pressable>
        </View>
        {contactSaved ? (
          <Text style={styles.contactSavedText}>✓ Emergency contact saved!</Text>
        ) : null}

        {activeTimer && (activeTimer.status === 'active' || activeTimer.status === 'alerted') ? (
          <View style={styles.activeTimerBanner}>
            <Text style={styles.activeTimerBannerText}>
              {activeTimer.status === 'alerted'
                ? 'Safety check-in overdue! Tap to confirm you are safe.'
                : `Safety Timer armed (${activeTimer.duration_minutes}m + ${activeTimer.grace_minutes}m grace)`}
            </Text>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => setBeaconModalVisible(true)}
          style={({ pressed }) => [styles.testBeaconBtn, pressed && styles.pressed]}>
          <Text style={styles.testBeaconText}>
            {activeTimer ? 'Manage Safety Timer & Beacon' : 'Open Safety Beacon & Timer'}
          </Text>
        </Pressable>
      </View>

      {/* Sign Out Action */}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void logout();
        }}
        style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>

      {/* Test Beacon Modal */}
      <SafetyBeaconModal
        visible={beaconModalVisible}
        onClose={() => setBeaconModalVisible(false)}
        partnerName="Test Partner"
        meetingSpot="Gate 2, Nehru Park"
        onTimerUpdated={setActiveTimer}
      />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (palette:typeof night)=>StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.paper },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: 16, paddingBottom: 80 },
  card: {...cardSurface, backgroundColor:palette.white},
  profileHeader: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: palette.line },
  avatarBtn: { position: 'relative', width: 64, height: 64, justifyContent: 'center', alignItems: 'center' },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditIcon: { fontSize: 11 },
  avatarFallback: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 26, fontWeight: '800' },
  profileCopy: { flex: 1, marginLeft: 14 },
  name: { color: palette.ink, fontSize: 24, letterSpacing: -0.8, fontWeight: '900' },
  email: { color: palette.muted, fontSize: 13, marginTop: 2 },
  stravaVerifiedPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFEDD5',
    borderWidth: 1,
    borderColor: '#FB923C',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  stravaVerifiedText: {
    color: '#EA580C',
    fontSize: 11,
    fontWeight: '800',
  },
  streakText: { color: palette.blue, fontSize: 12, fontWeight: '700', marginTop: 4 },
  modeBadge: {
    alignSelf: 'flex-start',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 16,
  },
  modeBadgeText: { fontWeight: '700', fontSize: 12 },
  stats: {
    flexDirection: 'row',
    paddingVertical: 14,
    marginTop: 16,
    backgroundColor: palette.ink, borderRadius: 16,
    alignItems: 'center',
  },
  stat: { flex: 1, alignItems: 'center' },
  statLabel: { color: '#BBC1E5', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  statValue: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginTop: 4 },
  statDivider: { width: 1, height: 24, backgroundColor: palette.secondary },
  vibes: { marginTop: 16 },
  sectionLabel: { color: palette.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  vibeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  vibeChip: { backgroundColor: palette.paper, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  vibeChipText: { color: palette.secondary, fontSize: 12, fontWeight: '600' },

  safetyCard: {
    marginTop: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: palette.mist,
    padding: 18,
  },
  safetyHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  safetyIcon: {
    fontSize: 24,
    marginRight: 12,
    marginTop: 2,
  },
  safetyCopy: {
    flex: 1,
  },
  safetyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.accent,
  },
  safetySubtitle: {
    fontSize: 12,
    color: palette.secondary,
    marginTop: 4,
    lineHeight: 16,
  },
  contactInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  contactInput: {
    flex: 1,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: palette.ink,
  },
  saveContactBtn: {
    borderRadius: Radius.button,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveContactText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  contactSavedText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
  },
  activeTimerBanner: {
    marginTop: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  activeTimerBannerText: {
    color: '#92400E',
    fontSize: 12,
    fontWeight: '700',
  },
  testBeaconBtn: {
    backgroundColor: palette.white,
    borderWidth: 1.5,
    borderColor: '#EF4444',
    borderRadius: Radius.button,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  testBeaconText: {
    color: '#DC2626',
    fontWeight: '800',
    fontSize: 13,
  },
  signOut: { alignItems: 'center', padding: 16, marginTop: 14 },
  signOutText: { color: '#EF4444', fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.7 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  syncGpsBtn: {
    borderWidth: 1,
    borderRadius: Radius.button,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  syncGpsText: {
    fontSize: 11,
    fontWeight: '700',
  },
  geoCoordsText: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.ink,
    marginBottom: 4,
  },
  geoHelpText: {
    fontSize: 12,
    color: palette.muted,
    lineHeight: 16,
  },
  perksSection: {
    marginTop: 16,
    gap: 10,
  },
  perksKicker: {
    fontSize: 11,
    fontWeight: '800',
    color: palette.muted,
    letterSpacing: 1.4,
    marginLeft: 4,
  },
});

const lightStyles=makeStyles(palette);
const darkStyles=makeStyles(night);
