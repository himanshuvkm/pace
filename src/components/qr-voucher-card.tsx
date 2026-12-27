import { night, pace, pace as palette } from '@/constants/pace';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import QRCode from 'qrcode';
import { Radius } from '@/constants/theme';
import { CafeVoucher } from '@/types/run';
import { useRunMode } from '@/context/mode-context';
import { apiClient } from '@/api/client';

interface QrVoucherCardProps {
  voucher: CafeVoucher;
  onRedeemed?: (updated: CafeVoucher) => void;
}

function QrMatrix({ value, size = 148, darkMode }: { value: string; size?: number; darkMode:boolean }) {
  const matrix = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const rows: boolean[][] = [];
    for (let r = 0; r < count; r += 1) {
      const row: boolean[] = [];
      for (let c = 0; c < count; c += 1) {
        row.push(Boolean(qr.modules.get(r, c)));
      }
      rows.push(row);
    }
    return { count, rows };
  }, [value]);

  const styles=makeStyles(darkMode?night:palette);
  const cellSize = Math.floor(size / matrix.count);
  const actualSize = cellSize * matrix.count;

  return (
    <View style={[styles.qrFrame, { width: actualSize + 16, height: actualSize + 16 }]}>
      <View style={{ width: actualSize, height: actualSize }}>
        {matrix.rows.map((row, rIdx) => (
          <View key={rIdx} style={styles.qrRow}>
            {row.map((dark, cIdx) => (
              <View
                key={cIdx}
                style={{
                  width: cellSize,
                  height: cellSize,
                  backgroundColor: darkMode ? palette.ink : "#FFFFFF",
                }}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

export function QrVoucherCard({ voucher, onRedeemed }: QrVoucherCardProps) {
  const { theme, colors } = useRunMode();
  const styles=colors===palette?lightStyles:darkStyles;
  const [redeeming, setRedeeming] = useState(false);

  const expiresDate = new Date(voucher.expires_at).toLocaleDateString();
  const qrPayload = JSON.stringify({
    app: 'RunMate',
    code: voucher.code,
    cafe: voucher.cafe_id,
    discount: voucher.discount_pct,
  });

  const handleRedeem = async () => {
    if (voucher.redeemed || redeeming) return;
    setRedeeming(true);
    try {
      const res = await apiClient<{ voucher: CafeVoucher }>(
        `/api/runs/vouchers/${encodeURIComponent(voucher.code)}/redeem`,
        { method: 'POST' }
      );
      onRedeemed?.(res.voucher);
    } catch {
      // Ignore transient errors
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <View style={[styles.card, { borderColor: voucher.redeemed ? '#CBD5E1' : theme.primary }]}>
      <View style={styles.headerRow}>
        <Image source={{ uri: voucher.cafe_logo_url }} style={styles.cafeLogo} contentFit="cover" />
        <View style={styles.headerCopy}>
          <View style={[styles.discountPill, { backgroundColor: theme.light }]}>
            <Text style={[styles.discountText, { color: theme.primary }]}>
              {voucher.discount_pct}% OFF POST-RUN PERK
            </Text>
          </View>
          <Text style={styles.cafeName}>{voucher.cafe_name}</Text>
          <Text style={styles.cafeAddress} numberOfLines={2}>
            {voucher.cafe_address} ({voucher.distance_to_spot_km} km from spot)
          </Text>
        </View>
      </View>

      <Text style={styles.perkLabel}>{voucher.perk_label}</Text>

      <View style={styles.qrSection}>
        <QrMatrix value={qrPayload} darkMode={colors!==pace} />
        <Text style={styles.codeLabel}>{voucher.code}</Text>
        <Text style={styles.expiryText}>
          {voucher.redeemed
            ? `✓ Redeemed on ${voucher.redeemed_at ? new Date(voucher.redeemed_at).toLocaleDateString() : 'today'}`
            : `Show at counter • Valid until ${expiresDate}`}
        </Text>
      </View>

      {!voucher.redeemed ? (
        <Pressable
          accessibilityRole="button"
          onPress={handleRedeem}
          disabled={redeeming}
          style={({ pressed }) => [
            styles.redeemBtn,
            { backgroundColor: theme.primary },
            pressed && styles.pressed,
          ]}>
          {redeeming ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.redeemBtnText}>✓ Mark Redeemed at Cafe Counter</Text>
          )}
        </Pressable>
      ) : (
        <View style={styles.redeemedBanner}>
          <Text style={styles.redeemedBannerText}>VOUCHER REDEEMED</Text>
        </View>
      )}
    </View>
  );
}

const makeStyles=(palette:typeof night)=>StyleSheet.create({
  card: {
    backgroundColor: palette.white,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 16,
    shadowColor: palette.ink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cafeLogo: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: palette.line,
  },
  headerCopy: {
    flex: 1,
  },
  discountPill: {
    alignSelf: 'flex-start',
    borderRadius: Radius.chip,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 4,
  },
  discountText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  cafeName: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.ink,
  },
  cafeAddress: {
    fontSize: 11,
    color: palette.muted,
    marginTop: 2,
  },
  perkLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.secondary,
    backgroundColor: palette.paper,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: 12,
    textAlign: 'center',
  },
  qrSection: {
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 12,
  },
  qrFrame: {
    backgroundColor: palette.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrRow: {
    flexDirection: 'row',
  },
  codeLabel: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: palette.ink,
    marginTop: 10,
  },
  expiryText: {
    fontSize: 11,
    fontWeight: '600',
    color: palette.muted,
    marginTop: 3,
  },
  redeemBtn: {
    borderRadius: Radius.button,
    paddingVertical: 11,
    alignItems: 'center',
  },
  redeemBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  redeemedBanner: {
    backgroundColor: palette.paper,
    borderRadius: Radius.button,
    paddingVertical: 10,
    alignItems: 'center',
  },
  redeemedBannerText: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.muted,
    letterSpacing: 1,
  },
  pressed: {
    opacity: 0.85,
  },
});

const lightStyles=makeStyles(palette);
const darkStyles=makeStyles(night);
