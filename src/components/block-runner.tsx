import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { apiClient } from '@/api/client';
import { useRunMode } from '@/context/mode-context';

export function BlockRunner({ id, onBlocked }: { id: string; onBlocked: () => void }) {
  const [expanded, expand] = useState(false);
  const [report, setReport] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const { colors: c } = useRunMode();
  async function block() {
    setPending(true);
    try {
      await apiClient('/api/safety/block', {
        method: 'POST',
        body: JSON.stringify({ target: id, report }),
      });
      onBlocked();
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <View style={{ gap: 10, paddingHorizontal: 16 }}>
      <Pressable
        accessibilityRole="button"
        style={{ minHeight: 44, justifyContent: 'center' }}
        onPress={() => expand(!expanded)}
      >
        <Text style={{ color: c.accent }}>{expanded ? 'Cancel' : 'Report or block'}</Text>
      </Pressable>
      {expanded && (
        <>
          <Text style={{ color: c.ink }}>
            Blocking hides both profiles from each other and stops new invites and messages. Add a reason
            to file a report too.
          </Text>
          <TextInput
            value={report}
            onChangeText={setReport}
            placeholder="Reason for report (optional)"
            placeholderTextColor={c.muted}
            maxLength={500}
            multiline
            style={{
              minHeight: 60,
              color: c.ink,
              backgroundColor: c.surface,
              padding: 12,
              borderRadius: 12,
            }}
          />
          {error && (
            <Text accessibilityRole="alert" style={{ color: c.accent }}>
              Could not save. Try again.
            </Text>
          )}
          <Pressable
            disabled={pending}
            style={{ minHeight: 48, justifyContent: 'center' }}
            onPress={block}
          >
            <Text style={{ color: c.accent, fontWeight: '700' }}>
              {report.trim() ? 'Report and block' : 'Confirm block'}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}
