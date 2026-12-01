import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { useSlip } from '../../lib/slip';
import { colors } from '../../lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;
function icon(name: IconName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };
}

export default function TabsLayout() {
  const { legs } = useSlip();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.green, tabBarInactiveTintColor: colors.muted, headerStyle: { backgroundColor: colors.green }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '700' } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', headerTitle: 'SifuFinds', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="predictions" options={{ title: 'Predictions', tabBarIcon: icon('stats-chart') }} />
      <Tabs.Screen name="accumulators" options={{ title: 'Accas', tabBarIcon: icon('layers'), tabBarBadge: legs.length || undefined, tabBarBadgeStyle: { backgroundColor: colors.gold, color: colors.greenDarker } }} />
      <Tabs.Screen name="bookmakers" options={{ title: 'Bookmakers', tabBarIcon: icon('pricetags') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-circle') }} />
    </Tabs>
  );
}
