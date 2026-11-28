import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';
import { colors, radius, space } from '../lib/theme';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({ title, onPress, variant = 'primary', disabled, loading, accessibilityLabel }: { title: string; onPress: () => void; variant?: 'primary' | 'gold' | 'outline' | 'danger'; disabled?: boolean; loading?: boolean; accessibilityLabel?: string }) {
  const bg = { primary: colors.green, gold: colors.gold, outline: 'transparent', danger: colors.red }[variant];
  const fg = variant === 'outline' ? colors.green : variant === 'gold' ? colors.greenDarker : '#fff';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} disabled={disabled || loading} onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, variant === 'outline' && { borderWidth: 1.5, borderColor: colors.green }]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={{ marginBottom: space(3) }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} style={[s.input, error ? { borderColor: colors.red } : null]} {...props} />
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress} style={[s.chip, active && { backgroundColor: colors.green, borderColor: colors.green }]}>
      <Text style={[s.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, color = colors.green }: { label: string; color?: string }) {
  return <View style={[s.badge, { backgroundColor: color }]}><Text style={s.badgeText}>{label}</Text></View>;
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return <View style={s.section}><Text style={s.sectionTitle}>{title}</Text>{action}</View>;
}

export function Loading() {
  return <View style={s.center}><ActivityIndicator color={colors.green} size="large" /></View>;
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return <View style={s.empty}><Text style={s.emptyTitle}>{title}</Text>{body ? <Text style={s.muted}>{body}</Text> : null}</View>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ borderColor: colors.red, borderWidth: 1 }}>
      <Text style={{ color: colors.red, fontWeight: '600' }}>Could not load data</Text>
      <Text style={s.muted}>{message}</Text>
      {onRetry ? <View style={{ marginTop: space(2) }}><Button title="Try again" variant="outline" onPress={onRetry} /></View> : null}
    </Card>
  );
}

export const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius, padding: space(4), marginBottom: space(3), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  btn: { borderRadius: radius, paddingVertical: space(3.5), paddingHorizontal: space(4), alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  btnText: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: space(1) },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius, paddingHorizontal: space(3), paddingVertical: space(3), fontSize: 16, backgroundColor: '#fff', color: colors.text, minHeight: 48 },
  error: { color: colors.red, fontSize: 13, marginTop: space(1) },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: space(3), paddingVertical: space(2), marginRight: space(2), backgroundColor: '#fff', minHeight: 36, justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  badge: { borderRadius: 6, paddingHorizontal: space(2), paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space(4), marginBottom: space(2) },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(8) },
  empty: { alignItems: 'center', padding: space(6) },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: space(1), textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  h1: { fontSize: 26, fontWeight: '800', color: colors.text },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
  link: { color: colors.green, fontWeight: '700' },
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: space(4), paddingBottom: space(10) },
  row: { flexDirection: 'row', alignItems: 'center' },
});
