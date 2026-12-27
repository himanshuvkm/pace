import { night, pace as palette } from '@/constants/pace';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri, ResponseType, useAuthRequest } from 'expo-auth-session';
import { Radius } from '@/constants/theme';
import { apiClient } from '@/api/client';
import { useAuth } from '@/context/auth-context';
import { useRunMode } from '@/context/mode-context';
import type { StravaStats, User } from '@/types/auth';

WebBrowser.maybeCompleteAuthSession();

const STRAVA_DISCOVERY = {
  authorizationEndpoint: 'https://www.strava.com/oauth/mobile/authorize',
  tokenEndpoint: 'https://www.strava.com/oauth/token',
  revocationEndpoint: 'https://www.strava.com/oauth/deauthorize',
};

function formatSeconds(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return '—';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

function formatPace(paceMinPerKm: number): string {
  const totalSec = Math.round(paceMinPerKm * 60);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs} /km`;
}

export function StravaConnectCard() {
  const { user, refreshUser } = useAuth();
  const { colors }=useRunMode();
  const styles=colors===palette?lightStyles:darkStyles;
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const clientId = process.env.EXPO_PUBLIC_STRAVA_CLIENT_ID?.trim() || '';
  const redirectUri = makeRedirectUri({ scheme: 'pace', path: 'strava-auth' });

  const [request, , promptAsync] = useAuthRequest(
    {
      clientId: clientId || 'unconfigured',
      scopes: ['read,activity:read_all'],
      redirectUri,
      responseType: ResponseType.Code,
      usePKCE: false,
    },
    STRAVA_DISCOVERY
  );

  const handleConnectStrava = async () => {
    setError(null);
    setStatusMessage(null);

    if (!clientId) {
      // Fallback to dev demo sync when OAuth client ID is not configured in local environment
      if (__DEV__) {
        await handleSyncPayload({ demo: true });
        return;
      }
      setError('Strava OAuth is not configured (missing EXPO_PUBLIC_STRAVA_CLIENT_ID).');
      return;
    }

    setSyncing(true);
    try {
      const result = await promptAsync();
      if (result.type !== 'success') {
        if (result.type === 'error') {
          setError(result.error?.message || 'Strava authorization failed');
        }
        return;
      }

      const code = result.params?.code;
      if (!code) {
        setError('Strava did not return an authorization code.');
        return;
      }

      await handleSyncPayload({ code, redirect_uri: redirectUri });
    } catch (err: any) {
      setError(err?.message || 'Could not connect to Strava');
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncPayload = async (payload: {
    code?: string;
    redirect_uri?: string;
    demo?: boolean;
  }) => {
    setSyncing(true);
    setError(null);
    try {
      const res = await apiClient<{ user: User; strava_stats: StravaStats }>(
        '/api/users/strava/sync',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      await refreshUser();
      setStatusMessage(
        `Synced ${res.strava_stats.activities_synced} Strava runs! Verified pace: ${formatPace(
          res.strava_stats.verified_avg_pace_min_per_km
        )}`
      );
    } catch (err: any) {
      setError(err?.message || 'Strava telemetry sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    setSyncing(true);
    setError(null);
    setStatusMessage(null);
    try {
      await apiClient('/api/users/strava', { method: 'DELETE' });
      await refreshUser();
    } catch (err: any) {
      setError(err?.message || 'Could not disconnect Strava');
    } finally {
      setSyncing(false);
    }
  };

  const stats = user?.strava_stats;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.brandBadge}>
          <Text style={styles.brandBadgeText}>STRAVA</Text>
        </View>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Activity sync</Text>
          <Text style={styles.subtitle}>
            Verify your last 10 runs to update your pace and earn a badge.
          </Text>
        </View>
      </View>

      {user?.strava_verified && stats ? (
        <View style={styles.verifiedBox}>
          <View style={styles.verifiedBanner}>
            <Text style={styles.verifiedBannerText}>✓ VERIFIED STRAVA ATHLETE</Text>
            <Text style={styles.syncedCount}>{stats.activities_synced} runs synced</Text>
          </View>

          <View style={styles.metricsGrid}>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>VERIFIED PACE</Text>
              <Text style={styles.metricValue}>
                {formatPace(stats.verified_avg_pace_min_per_km)}
              </Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>LONGEST RUN</Text>
              <Text style={styles.metricValue}>{stats.longest_run_km} km</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>5K BEST</Text>
              <Text style={styles.metricValue}>{formatSeconds(stats.best_5k_sec)}</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>10K BEST</Text>
              <Text style={styles.metricValue}>{formatSeconds(stats.best_10k_sec)}</Text>
            </View>
          </View>

          <View style={styles.actionsRow}>
            <Pressable
              accessibilityRole="button"
              onPress={handleConnectStrava}
              disabled={syncing}
              style={({ pressed }) => [styles.resyncBtn, pressed && styles.pressed]}>
              {syncing ? (
                <ActivityIndicator color="#FC4C02" size="small" />
              ) : (
                <Text style={styles.resyncBtnText}>↻ Re-sync Runs</Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={handleDisconnect}
              disabled={syncing}
              style={({ pressed }) => [styles.disconnectBtn, pressed && styles.pressed]}>
              <Text style={styles.disconnectBtnText}>Disconnect</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.connectSection}>
          <Pressable
            accessibilityRole="button"
            onPress={handleConnectStrava}
            disabled={syncing || (Boolean(clientId) && !request)}
            style={({ pressed }) => [styles.connectBtn, pressed && styles.pressed]}>
            {syncing ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.connectBtnText}>
                {clientId ? 'Connect with Strava' : 'Sync activities'}
              </Text>
            )}
          </Pressable>
        </View>
      )}

      {statusMessage ? <Text style={styles.successText}>{statusMessage}</Text> : null}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const makeStyles=(palette:typeof night)=>StyleSheet.create({
  card: {
    marginTop: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.white,
    padding: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  brandBadge: {
    backgroundColor: '#FC4C02',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  brandBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  headerCopy: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.ink,
  },
  subtitle: {
    fontSize: 12,
    color: palette.secondary,
    marginTop: 3,
    lineHeight: 16,
  },
  verifiedBox: {
    marginTop: 14,
    backgroundColor: palette.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 12,
  },
  verifiedBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  verifiedBannerText: {
    color: '#EA580C',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  syncedCount: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricCell: {
    width: '48%',
    backgroundColor: palette.white,
    borderRadius: 10,
    padding: 10,
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: palette.ink,
    letterSpacing: 0.8,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.ink,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  resyncBtn: {
    flex: 2,
    borderWidth: 1,
    borderColor: '#FC4C02',
    borderRadius: Radius.button,
    paddingVertical: 9,
    alignItems: 'center',
  },
  resyncBtnText: {
    color: '#FC4C02',
    fontSize: 12,
    fontWeight: '800',
  },
  disconnectBtn: {
    flex: 1,
    backgroundColor: palette.paper,
    borderRadius: Radius.button,
    paddingVertical: 9,
    alignItems: 'center',
  },
  disconnectBtnText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  connectSection: {
    marginTop: 14,
  },
  connectBtn: {
    backgroundColor: '#FC4C02',
    borderRadius: Radius.button,
    paddingVertical: 12,
    alignItems: 'center',
  },
  connectBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  successText: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  errorText: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  pressed: {
    opacity: 0.85,
  },
});

const lightStyles=makeStyles(palette);
const darkStyles=makeStyles(night);
