import { useState } from 'react';
import { Linking, Platform } from 'react-native';
import { notify } from '../lib/confirm';
import { affiliateUrl, type ClickSource } from '../lib/api';
import { safeExternalUrl } from '../lib/validation';
import { Button } from './ui';

/** Opens a tracked, country-checked affiliate link resolved server-side. */
export function BookmakerButton({ bookmakerId, name, source, sourceId, campaign, title }: { bookmakerId: string; name: string; source: ClickSource; sourceId?: string; campaign?: string; title?: string }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const url = await affiliateUrl(bookmakerId, source, Platform.OS, { sourceId, campaign });
      const safe = safeExternalUrl(url);
      if (safe) await Linking.openURL(safe);
      else notify('Not available', `${name} is not available in your country.`);
    } catch (e) {
      notify('Could not open bookmaker', (e as Error).message);
    } finally { setBusy(false); }
  };
  return <Button title={title ?? `Visit ${name}`} variant="gold" onPress={go} loading={busy} accessibilityLabel={`Visit ${name} (affiliate link, opens externally)`} />;
}
