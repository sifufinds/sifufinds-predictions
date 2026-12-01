import { Linking, Text, View } from 'react-native';
import { colors, space } from '../lib/theme';

export function Disclaimer({ compact }: { compact?: boolean }) {
  return (
    <View style={{ padding: space(3), backgroundColor: '#fff7e6', borderRadius: 10, marginVertical: space(3), borderWidth: 1, borderColor: '#f3e2b3' }} accessibilityRole="text">
      <Text style={{ fontSize: 12, color: colors.text, lineHeight: 18 }}>
        <Text style={{ fontWeight: '800' }}>18+ only. </Text>
        Predictions are statistical probabilities, not guarantees. Never bet more than you can afford to lose.
        {compact ? ' ' : ' SifuFinds may earn a commission when you join a bookmaker through our links. '}
        <Text style={{ color: colors.green, fontWeight: '700' }} onPress={() => Linking.openURL('https://www.begambleaware.org')}>BeGambleAware.org</Text>
      </Text>
    </View>
  );
}
