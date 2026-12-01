import { Image, Linking, Platform, Pressable, Text, View } from 'react-native';
import { useEffect } from 'react';
import { adsFor, affiliateUrl, type Ad } from '../lib/api';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { useQuery } from '../lib/useQuery';
import { safeExternalUrl } from '../lib/validation';
import { colors, space } from '../lib/theme';
import { Card, s } from './ui';

/** Sponsored placement. Always carries a visible disclosure label; nothing renders when no active campaign exists. */
export function AdSlot({ placement }: { placement: string }) {
  const { profile } = useAuth();
  const country = profile?.country_code;
  const { data } = useQuery(() => adsFor(placement, country), [placement, country]);
  const ad: Ad | undefined = data?.[0];
  useEffect(() => { if (ad) supabase.rpc('record_ad_event', { p_ad: ad.id, p_event: 'impression', p_country: country ?? null }).then(() => {}); }, [ad, country]);
  if (!ad) return null;
  const open = async () => {
    supabase.rpc('record_ad_event', { p_ad: ad.id, p_event: 'click', p_country: country ?? null }).then(() => {});
    const url = ad.bookmaker_id ? await affiliateUrl(ad.bookmaker_id, 'advertisement', Platform.OS, { sourceId: ad.id }) : ad.destination_url;
    const safe = safeExternalUrl(url);
    if (safe) Linking.openURL(safe);
  };
  return (
    <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={`${ad.disclosure_label || 'Sponsored'}: ${ad.title}`}>
      <Card style={{ borderColor: colors.gold, borderWidth: 1 }}>
        <Text style={{ fontSize: 11, fontWeight: '800', color: colors.gold, marginBottom: space(1) }}>{(ad.disclosure_label || 'Sponsored').toUpperCase()}</Text>
        <View style={[s.row, { gap: space(3) }]}>
          {ad.image_url ? <Image source={{ uri: ad.image_url }} style={{ width: 56, height: 56, borderRadius: 8 }} accessibilityIgnoresInvertColors /> : null}
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', fontSize: 15, color: colors.text }}>{ad.title}</Text>
            {ad.body ? <Text style={s.muted}>{ad.body}</Text> : null}
          </View>
        </View>
        <Text style={[s.muted, { fontSize: 11, marginTop: space(2) }]}>18+. T&Cs apply. Gamble responsibly.</Text>
      </Card>
    </Pressable>
  );
}
