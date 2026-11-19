import { Tabs } from 'expo-router';
import { BarChart3, CreditCard, Home, Settings } from 'lucide-react-native';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, SPACING, TYPOGRAPHY } from '../../src/constants';
import { useTheme } from '../../src/hooks';

interface TabIconProps {
  focused: boolean;
  children: React.ReactNode;
}

function TabIconWrap({ focused, children }: TabIconProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.iconPill,
        focused && { backgroundColor: colors.lightPurple },
      ]}
    >
      {children}
    </View>
  );
}

export default function TabLayout(): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'ios' ? 16 : 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: [
          styles.tabBar,
          shadows.md,
          {
            backgroundColor: colors.surfaceElevated,
            borderTopColor: colors.borderSubtle,
            height: 60 + bottomInset,
            paddingBottom: bottomInset,
          },
        ],
        tabBarLabelStyle: styles.tabBarLabel,
        tabBarItemStyle: styles.tabBarItem,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <Home size={20} color={color} strokeWidth={focused ? 2.3 : 1.9} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="subscriptions"
        options={{
          title: 'Plans',
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <CreditCard
                size={20}
                color={color}
                strokeWidth={focused ? 2.3 : 1.9}
              />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Insights',
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <BarChart3
                size={20}
                color={color}
                strokeWidth={focused ? 2.3 : 1.9}
              />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <Settings
                size={20}
                color={color}
                strokeWidth={focused ? 2.3 : 1.9}
              />
            </TabIconWrap>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    borderTopWidth: 1,
    paddingTop: SPACING.xs,
  },
  tabBarLabel: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 11,
    fontWeight: TYPOGRAPHY.weights.semibold,
    marginTop: 2,
  },
  tabBarItem: {
    paddingVertical: 2,
  },
  iconPill: {
    width: 44,
    height: 30,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
