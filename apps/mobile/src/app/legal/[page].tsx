import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { Empty, s } from '../../components/ui';
import { LEGAL } from '../../lib/legal';
import { space } from '../../lib/theme';

export default function LegalPage() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const doc = LEGAL[page];
  if (!doc) return <Empty title="Page not found" />;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Stack.Screen options={{ title: doc.title }} />
      <Text style={[s.body, { lineHeight: 24 }]} selectable>{doc.body}</Text>
      <Text style={[s.muted, { marginTop: space(6) }]}>SifuFinds · sifufinds.com</Text>
    </ScrollView>
  );
}
