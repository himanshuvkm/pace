import { BlockRunner } from '@/components/block-runner';
import { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, FlatList, KeyboardAvoidingView, Modal, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Icon from '@expo/vector-icons/MaterialIcons';
import { router } from 'expo-router';
import { type } from '@/constants/pace';
import { useRunMode } from '@/context/mode-context';
import { useAuth } from '@/context/auth-context';
import { apiClient, resolveAssetUrl } from '@/api/client';
import { useUserLocation } from '@/hooks/use-user-location';
import { Runner } from '@/types/runner';
import { RunnerCard, Portrait, clockTime } from '@/components/runner-card';
import { NativeMapView } from '@/components/native-map-view';
import { MapSearchBar } from '@/components/map-search-bar';
import { SegmentedControl } from '@/components/segmented-control';
import { SendInviteModal } from '@/components/send-invite-modal';

export default function DiscoverScreen() {
  const { user } = useAuth();
  const { colors: c, mode, setMode, dark, toggleDark, route, selectRoute } = useRunMode();
  const loc = useUserLocation();
  const center = route?.waypoints[0] ?? loc.coords;
  const { lat, lng } = center;
  const [radius, setRadius] = useState(3);
  const [view, setView] = useState<'feed' | 'map'>('feed');
  const [panel, setPanel] = useState<'location' | 'filters' | null>(null);
  const [query, setQuery] = useState('');
  const [slot, setSlot] = useState('Any');
  const [pace, setPace] = useState('Any');
  const [verified, setVerified] = useState(false);
  const [profile, setProfile] = useState<Runner | null>(null);
  const [invite, setInvite] = useState<Runner | null>(null);
  const [sent, setSent] = useState(false);
  const [index, setIndex] = useState(0);
  const [reload, refresh] = useState(0);
  const url = '/api/runners?mode=' + mode + '&radius=' + radius + '&lat=' + lat + '&lng=' + lng;
  const [result, setResult] = useState<{
    url: string;
    data: Runner[];
    error?: boolean;
    reload: number;
  }>();
  useEffect(() => {
    let active = true;
    apiClient<{ runners: Runner[] }>(url)
      .then(({ runners }) => {
        if (active) {
          setResult({ url, data: runners, reload });
          setIndex(0);
        }
      })
      .catch(() => {
        if (active) setResult({ url, data: [], error: true, reload });
      });
    return () => {
      active = false;
    };
  }, [url, reload]);
  const runners = (result?.url === url ? result.data : []).filter((r) => {
    const p = r.pace_min_per_km;
    return (
      (!verified || r.strava_verified) &&
      (slot === 'Any' ||
        r.preferred_time_slot === slot.toLowerCase() ||
        r.preferred_time_slot === 'flexible') &&
      (pace === 'Any' || (pace === '<5' ? p < 5 : pace === '5–6' ? p >= 5 && p <= 6 : p > 6)) &&
      [r.name, r.bio, ...r.running_vibe, clockTime(Math.round(p * 60))]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  });
  const i = index % Math.max(1, runners.length);
  const current = runners[i];
  const hour = new Date().getHours();
  const avatar = resolveAssetUrl(user?.avatar_thumbnail_url || user?.avatar_url);
  const title = { fontFamily: type.display, fontSize: 20, color: c.ink };
  const label = { fontFamily: type.label, fontSize: 14, color: c.secondary };
  const openInvite = (r: Runner) => {
    setProfile(null);
    setInvite(r);
  };
  const header = (
    <View style={{ gap: 12, paddingVertical: 12 }}>
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPanel(panel === 'location' ? null : 'location')}
          style={{ flex: 1, gap: 4, minHeight: 44 }}
        >
          <Text style={label}>
            Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'},{' '}
            {user?.name.split(' ')[0]}
          </Text>
          <View style={[s.row, { gap: 3 }]}>
            <Icon name="location-on" size={19} color={c.accent} />
            <Text numberOfLines={1} style={[label, { fontSize: 16, color: c.ink, flexShrink: 1 }]}>
              {route?.location_name ?? (loc.loading ? 'Locating…' : loc.addressName)}
            </Text>
            <Icon name="expand-more" size={19} color={c.secondary} />
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Use current location"
          disabled={loc.loading}
          style={[s.circle, { backgroundColor: c.white }]}
          onPress={() => {
            selectRoute(null);
            void loc.refreshLocation();
          }}
        >
          <Icon name="my-location" size={20} color={loc.isGpsActive && !route ? c.accent : c.muted} />
        </Pressable>
        <Pressable
          accessibilityLabel="Toggle dark mode"
          accessibilityRole="button"
          style={[s.circle, { backgroundColor: c.white }]}
          onPress={toggleDark}
        >
          <Icon name={dark ? 'light-mode' : 'dark-mode'} size={22} color={c.ink} />
        </Pressable>
        <Pressable
          accessibilityLabel="Your profile"
          accessibilityRole="button"
          style={[s.circle, { backgroundColor: c.mist }]}
          onPress={() => router.push('/profile')}
        >
          {avatar ? (
            <Image source={avatar} style={s.circle} />
          ) : (
            <Text style={label}>{user?.name[0]}</Text>
          )}
        </Pressable>
      </View>
      {loc.errorMsg && panel !== 'location' && !route && (
        <Text accessibilityRole="alert" style={{ color: c.accent, fontSize: 13 }}>
          {loc.errorMsg}
        </Text>
      )}
      {route && (
        <Pressable style={[s.row, { minHeight: 44 }]} onPress={() => selectRoute(null)}>
          <Text style={[label, { flex: 1 }]}>Planning · {route.title}</Text>
          <Icon name="close" color={c.ink} size={20} />
        </Pressable>
      )}
      {panel === 'location' && (
        <MapSearchBar
          currentAddress={loc.addressName}
          isGpsActive={loc.isGpsActive}
          loading={loc.loading}
          error={loc.errorMsg}
          onRecenterGps={() => {
            selectRoute(null);
            void loc.refreshLocation();
          }}
          onSearch={async (q) => {
            const ok = await loc.searchLocation(q);
            if (ok) {
              selectRoute(null);
              setPanel(null);
            }
            return ok;
          }}
        />
      )}
      <SegmentedControl
        options={[
          ['pace_partner', 'Pace Partner'],
          ['running_date', 'Running Date'],
        ]}
        value={mode}
        onChange={setMode}
      />
      <View style={s.row}>
        <View style={[s.row, s.field, { backgroundColor: c.white, borderColor: c.line }]}>
          <Icon name="search" size={20} color={c.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            style={{ flex: 1, color: c.ink, fontFamily: type.body, fontSize: 15, minHeight: 44 }}
            placeholder="Search pace, interest or runner"
            placeholderTextColor={c.muted}
            clearButtonMode="while-editing"
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Advanced filters"
          onPress={() => setPanel(panel === 'filters' ? null : 'filters')}
          style={[
            s.circle,
            { backgroundColor: panel === 'filters' || verified || slot !== 'Any' ? c.mist : c.white },
          ]}
        >
          <Icon name="tune" size={22} color={c.ink} />
        </Pressable>
      </View>
      {panel === 'filters' && (
        <>
          <Text style={label}>Pace in min/km</Text>
          <SegmentedControl
            compact
            value={pace}
            options={['Any', '<5', '5–6', '>6'].map((k) => [k, k])}
            onChange={setPace}
          />
          <SegmentedControl
            compact
            value={slot}
            options={['Any', 'Morning', 'Evening'].map((k) => [k, k])}
            onChange={setSlot}
          />
          <Pressable
            style={[s.row, { minHeight: 44 }]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: verified }}
            onPress={() => setVerified(!verified)}
          >
            <Icon name={verified ? 'check-box' : 'check-box-outline-blank'} size={22} color={c.accent} />
            <Text style={label}>Strava verified only</Text>
          </Pressable>
        </>
      )}
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Radius ' + radius + ' km. Tap to change'}
          onPress={() => setRadius(radius === 3 ? 5 : radius === 5 ? 10 : 3)}
          style={[s.row, s.chip, { backgroundColor: c.lime }]}
        >
          <Icon name="radar" size={16} color="#1B4332" />
          <Text style={[label, { color: '#1B4332', fontSize: 12 }]}>Within {radius} km</Text>
        </Pressable>
        <Pressable
          onPress={() => setPanel(panel === 'filters' ? null : 'filters')}
          style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={[label, { fontSize: 12, textAlign: 'center' }]}>
            {pace === 'Any' ? 'All paces' : pace + ' /km'}
          </Text>
        </Pressable>
        <View style={{ width: '36%' }}>
          <SegmentedControl
            compact
            options={[
              ['feed', 'Deck'],
              ['map', 'Map'],
            ]}
            value={view}
            onChange={setView}
          />
        </View>
      </View>
      {sent && (
        <Pressable onPress={() => setSent(false)}>
          <Text accessibilityRole="alert" style={{ color: c.pine }}>
            Invite sent. Follow it in Invites. ×
          </Text>
        </Pressable>
      )}
    </View>
  );
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.paper }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {view === 'map' ? (
        <>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: '49%', flexGrow: 0, paddingHorizontal: 20 }}
          >
            {header}
          </ScrollView>
          <NativeMapView
            userLat={lat}
            userLng={lng}
            radiusKm={radius}
            runners={runners}
            onLocationChange={(a, b) => {
              selectRoute(null);
              void loc.setManualLocation(a, b);
            }}
            onInvite={openInvite}
            addressName={route?.location_name ?? loc.addressName}
            isGpsActive={!route && loc.isGpsActive}
          />
          <Text style={[label, { padding: 8 }]}>Approximate locations · Drag the center to explore</Text>
          <FlatList
            horizontal
            style={{ flexGrow: 0 }}
            data={runners}
            keyExtractor={(r) => r.id}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => setProfile(item)}
                style={[s.row, { padding: 12, backgroundColor: c.white, borderRadius: 18, margin: 6 }]}
              >
                <View style={{ width: 60, borderRadius: 14, overflow: 'hidden' }}>
                  <Portrait runner={item} small />
                </View>
                <Text style={label}>
                  {item.name}
                  {'\n'}
                  {clockTime(Math.round(item.pace_min_per_km * 60))} /km · {item.preferred_distance_km}{' '}
                  km
                </Text>
              </Pressable>
            )}
          />
        </>
      ) : (
        <FlatList
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
          data={runners.filter((r) => r !== current)}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          refreshing={!!result && result.reload !== reload}
          onRefresh={() => refresh((n) => n + 1)}
          keyExtractor={(r) => r.id}
          ListHeaderComponent={
            <>
              {header}
              {result?.url !== url ? (
                <View
                  style={{ height: 360, backgroundColor: c.surface, borderRadius: 24 }}
                  accessibilityLabel="Loading runners"
                />
              ) : current ? (
                <>
                  <View style={[s.row, { justifyContent: 'space-between', marginVertical: 12 }]}>
                    <Text style={title}>Top match near you</Text>
                    <Text style={label}>
                      {i + 1} of {runners.length}
                    </Text>
                  </View>
                  <RunnerCard
                    key={current.id}
                    runner={current}
                    onOpen={() => setProfile(current)}
                    onNext={runners.length > 1 ? () => setIndex(i + 1) : undefined}
                    onInvite={openInvite}
                  />
                  {runners.length > 1 && (
                    <Text style={[title, { marginVertical: 20 }]}>Nearby partners</Text>
                  )}
                </>
              ) : (
                <View style={{ paddingVertical: 38, gap: 12 }}>
                  <Text style={title}>
                    {result.error ? 'Couldn’t load runners' : 'No matches nearby'}
                  </Text>
                  <Text style={label}>
                    {result.error
                      ? 'Check your connection and pull to refresh.'
                      : 'Try a wider radius or change your filters.'}
                  </Text>
                </View>
              )}
            </>
          }
          renderItem={({ item }) => (
            <View
              style={{
                width: '48%',
                borderRadius: 18,
                backgroundColor: c.white,
                overflow: 'hidden',
                marginBottom: 14,
              }}
            >
              <Pressable onPress={() => setProfile(item)}>
                <Portrait runner={item} small />
                <Text style={[label, { padding: 10, fontSize: 13 }]}>
                  {clockTime(Math.round(item.pace_min_per_km * 60))} /km · {item.preferred_distance_km}{' '}
                  km
                </Text>
              </Pressable>
              <Pressable
                onPress={() => openInvite(item)}
                style={{
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.surface,
                }}
              >
                <Text style={[label, { color: c.accent }]}>Invite</Text>
              </Pressable>
            </View>
          )}
        />
      )}
      </KeyboardAvoidingView>
      <Modal
        visible={!!profile}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setProfile(null)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: c.paper }}>
          <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
            <Pressable onPress={() => setProfile(null)} style={{ minHeight: 44 }}>
              <Text style={label}>Close</Text>
            </Pressable>
            {profile && <RunnerCard runner={profile} onInvite={openInvite} />}
            {profile && (
              <BlockRunner
                id={profile.id}
                onBlocked={() => {
                  setProfile(null);
                  refresh((n) => n + 1);
                }}
              />
            )}
          </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
      {invite && (
        <SendInviteModal
          visible
          runner={invite}
          initialDistanceKm={route?.distance_km ?? invite.preferred_distance_km}
          onClose={() => setInvite(null)}
          onSuccess={() => setSent(true)}
        />
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { borderRadius: 24, minHeight: 44, paddingHorizontal: 10, gap: 4 },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  field: { flex: 1, paddingHorizontal: 14, borderWidth: 1, borderRadius: 28 },
});
