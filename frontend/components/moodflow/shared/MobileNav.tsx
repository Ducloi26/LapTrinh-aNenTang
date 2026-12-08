import React from 'react';
import { ScrollView, Pressable, StyleSheet } from 'react-native';
import { COLORS, NAV_ITEMS, NavItem } from '@/constants/moodflow';
import Icon from '@/components/moodflow/shared/Icon';

interface MobileNavProps {
  page: string;
  setPage: (p: string) => void;
  items?: NavItem[];
  onLogout?: () => void;
}

export default function MobileNav({ page, setPage, onLogout, items = NAV_ITEMS }: MobileNavProps) {

  return (
    <ScrollView horizontal style={styles.container} contentContainerStyle={styles.tabs}>
      {items.map((item) => {
        const active = page === item.id;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={item.id === 'settings' ? 'Cài đặt' : item.label}
            accessibilityState={{ selected: active }}
            onPress={() => setPage(item.id)}
            style={styles.tab}
          >
            <Icon
              name={item.icon}
              size={20}
              color={active ? COLORS.text : COLORS.faint}
            />
          </Pressable>
        );
      })}
      {onLogout && (
        <Pressable accessibilityRole="button" accessibilityLabel="Đăng xuất" onPress={onLogout} style={styles.tab}>
          <Icon name="logout" size={18} color={COLORS.danger} />
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 54,
    flexGrow: 0,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  tabs: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-evenly',
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    minWidth: 44,
    minHeight: 44,
  },
});
