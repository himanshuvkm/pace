import React from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Radius } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';

interface SafetyBeaconModalProps {
  visible: boolean;
  onClose: () => void;
  partnerName?: string;
  meetingSpot?: string;
  meetingTime?: string;
  targetDate?: string;
  lat?: number;
  lng?: number;
}

export function SafetyBeaconModal({
  visible,
  onClose,
  partnerName = 'Run Partner',
  meetingSpot = 'Nehru Park Gate 2',
  meetingTime = '06:30 AM',
  targetDate = 'Today',
  lat,
  lng,
}: SafetyBeaconModalProps) {
  const { user } = useAuth();

  const currentLat = lat ?? user?.last_lat ?? 28.6139;
  const currentLng = lng ?? user?.last_lng ?? 77.2090;
  const emergencyPhone = user?.emergency_contact || '+919876543210';

  const mapsLink = `https://maps.google.com/?q=${currentLat},${currentLng}`;

  const dispatchMessage = `🚨 RUNMATE SAFETY BEACON 🚨
Runner: ${user?.name || 'RunMate User'}
Status: Rendezvous Run Active
Partner: ${partnerName}
Spot: ${meetingSpot}
Scheduled: ${targetDate} at ${meetingTime}
Live GPS: ${currentLat.toFixed(5)}, ${currentLng.toFixed(5)}
Map Link: ${mapsLink}
Emergency Contact: ${emergencyPhone}`;

  const handleWhatsApp = async () => {
    const encoded = encodeURIComponent(dispatchMessage);
    const cleanPhone = emergencyPhone.replace(/[^0-9]/g, '');
    const url = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    try {
      await Linking.openURL(url);
    } catch {
      // Fallback
    }
  };

  const handleSMS = async () => {
    const encoded = encodeURIComponent(dispatchMessage);
    const url = `sms:${emergencyPhone}?body=${encoded}`;
    try {
      await Linking.openURL(url);
    } catch {
      // Fallback
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.beaconIconWrapper}>
              <Text style={styles.beaconIcon}>🚨</Text>
            </View>
            <View style={styles.headerCopy}>
              <Text style={styles.kicker}>1-TAP DISPATCH</Text>
              <Text style={styles.title}>Safety Beacon</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          <Text style={styles.subtitle}>
            Instantly transmits your rendezvous contract details, runner credentials, and live GPS coordinates to your emergency contact.
          </Text>

          {/* Dispatch Message Preview */}
          <ScrollView style={styles.previewBox}>
            <Text style={styles.previewText}>{dispatchMessage}</Text>
          </ScrollView>

          {/* Dispatch Actions */}
          <Pressable
            accessibilityRole="button"
            onPress={handleWhatsApp}
            style={({ pressed }) => [styles.actionBtn, styles.waBtn, pressed && styles.pressed]}>
            <Text style={styles.btnText}>💬 Dispatch via WhatsApp</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={handleSMS}
            style={({ pressed }) => [styles.actionBtn, styles.smsBtn, pressed && styles.pressed]}>
            <Text style={styles.btnText}>📱 Dispatch via SMS</Text>
          </Pressable>

          <Pressable onPress={onClose} style={styles.dismissBtn}>
            <Text style={styles.dismissText}>Dismiss Beacon</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  beaconIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  beaconIcon: {
    fontSize: 22,
  },
  headerCopy: {
    flex: 1,
    marginLeft: 12,
  },
  kicker: {
    color: '#EF4444',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 6,
    borderRadius: Radius.button,
    backgroundColor: '#F1F5F9',
  },
  closeBtnText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    marginTop: 12,
    lineHeight: 18,
  },
  previewBox: {
    maxHeight: 180,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginVertical: 14,
  },
  previewText: {
    fontFamily: 'monospace',
    fontSize: 12,
    color: '#334155',
    lineHeight: 18,
  },
  actionBtn: {
    borderRadius: Radius.button,
    paddingVertical: 13,
    alignItems: 'center',
    marginVertical: 4,
  },
  waBtn: {
    backgroundColor: '#25D366',
  },
  smsBtn: {
    backgroundColor: '#0284C7',
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  dismissBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 6,
  },
  dismissText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
