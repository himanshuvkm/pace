import { Tabs, TabList, TabTrigger, TabSlot, TabTriggerSlotProps, TabListProps } from 'expo-router/ui';
import { Pressable, Text, View, StyleSheet } from 'react-native';

import { MaxContentWidth } from '@/constants/theme';
import { Image } from 'expo-image';
import { pace } from '@/constants/pace';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/(tabs)" asChild>
            <TabButton icon={require('../../assets/images/pace/discover.png')}>Discover</TabButton>
          </TabTrigger>
          <TabTrigger name="invites" href="/(tabs)/invites" asChild>
            <TabButton icon={require('../../assets/images/pace/invites.png')}>Invites</TabButton>
          </TabTrigger>
          <TabTrigger name="routes" href="/(tabs)/routes" asChild>
            <TabButton icon={require('../../assets/images/pace/routes.png')}>Routes</TabButton>
          </TabTrigger>
          <TabTrigger name="messages" href="/(tabs)/messages" asChild>
            <TabButton icon={require('../../assets/images/pace/messages.png')}>Messages</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, icon, isFocused, ...props }: TabTriggerSlotProps & { icon: number }) {
  return (
    <Pressable
      {...(props as React.ComponentProps<typeof Pressable>)}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <View style={[styles.iconWrap, isFocused && styles.selected]}>
        <Image source={icon} style={styles.icon} />
      </View>
      <Text style={[styles.label, isFocused && styles.active]}>{children}</Text>
    </Pressable>
  );
}

function CustomTabList({ children, ...props }: TabListProps) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View {...props} style={[styles.bar, { paddingBottom: bottom }]}>
      <View style={styles.row}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: '100%',
    backgroundColor: pace.white,
    borderTopWidth: 1,
    borderColor: pace.line,
    alignItems: 'center',
  },
  row: { flexDirection: 'row', width: '100%', maxWidth: MaxContentWidth },
  button: { flex: 1, alignItems: 'center', paddingVertical: 8, gap: 3 },
  pressed: { opacity: 0.65 },
  selected: { backgroundColor: pace.lime },
  iconWrap: { width: 56, height: 30, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 21, height: 21 },
  label: { color: '#000', fontSize: 12 },
  active: { fontWeight: '700' },
});
