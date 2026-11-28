import { ScrollView } from 'react-native';
import { AccaCard } from '../components/AccaCard';
import { PredictionCard } from '../components/PredictionCard';
import { Empty, ErrorBox, Loading, SectionTitle, s } from '../components/ui';
import { listAccas, PREDICTION_SELECT, type Prediction } from '../lib/api';
import { supabase } from '../lib/supabase';
import { must, useQuery } from '../lib/useQuery';

export default function Saved() {
  const { data, error, loading, reload } = useQuery(async () => {
    const [saved, accas] = await Promise.all([
      must(supabase.from('saved_predictions').select(`created_at, predictions(${PREDICTION_SELECT})`).order('created_at', { ascending: false }).limit(100)) as unknown as Promise<{ predictions: Prediction }[]>,
      listAccas({ mine: true }),
    ]);
    return { preds: saved.map((x) => x.predictions).filter(Boolean), accas };
  });
  if (loading && !data) return <Loading />;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      <SectionTitle title="My accumulators" />
      {data?.accas.length ? data.accas.map((a) => <AccaCard key={a.id} a={a} />) : <Empty title="No saved accumulators" />}
      <SectionTitle title="Saved predictions" />
      {data?.preds.length ? data.preds.map((p) => <PredictionCard key={p.id} p={p} showSlip={false} />) : <Empty title="No saved predictions" body="Tap Save on any prediction to track it here." />}
    </ScrollView>
  );
}
