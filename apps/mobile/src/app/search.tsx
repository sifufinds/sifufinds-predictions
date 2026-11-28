import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { Card, Empty, Field, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { kickoff } from '../lib/format';
import { useQuery } from '../lib/useQuery';
import { supabase } from '../lib/supabase';
import { colors, space } from '../lib/theme';

interface Results { teams: { id: string; name: string }[]; competitions: { id: string; name: string; country_code: string | null }[]; players: { id: string; name: string; position: string | null }[]; fixtures: { id: string; kickoff_at: string; home: { name: string }; away: { name: string } }[] }

async function searchAll(term: string): Promise<Results> {
  const like = `%${term.replace(/[%_]/g, '')}%`;
  const [teams, competitions, players] = await Promise.all([
    supabase.from('teams').select('id, name').ilike('name', like).limit(10),
    supabase.from('competitions').select('id, name, country_code').ilike('name', like).eq('active', true).limit(10),
    supabase.from('players').select('id, name, position').ilike('name', like).limit(10),
  ]);
  const teamIds = (teams.data ?? []).map((x) => x.id);
  const since = new Date(Date.now() - 3 * 3600_000).toISOString();
  const fixtures = teamIds.length ? await supabase.from('fixtures').select('id, kickoff_at, home:teams!fixtures_home_team_id_fkey(name), away:teams!fixtures_away_team_id_fkey(name)')
    .or(`home_team_id.in.(${teamIds.join(',')}),away_team_id.in.(${teamIds.join(',')})`).gte('kickoff_at', since).order('kickoff_at').limit(10) : { data: [] };
  return { teams: teams.data ?? [], competitions: competitions.data ?? [], players: players.data ?? [], fixtures: (fixtures.data ?? []) as unknown as Results['fixtures'] };
}

export default function Search() {
  const { session } = useAuth();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const favQ = useQuery(async () => {
    const { data } = await supabase.from('user_favourites').select('entity_type, entity_id');
    return new Set((data ?? []).map((f) => `${f.entity_type}:${f.entity_id}`));
  }, []);
  const favs = favQ.data ?? new Set<string>();
  const { data: found } = useQuery(() => (term.length >= 2 ? searchAll(term) : Promise.resolve(null)), [term]);
  const r = q.trim().length >= 2 ? found : null;

  const toggleFav = async (type: 'team' | 'competition' | 'player', id: string) => {
    const k = `${type}:${id}`;
    if (favs.has(k)) await supabase.from('user_favourites').delete().eq('entity_type', type).eq('entity_id', id);
    else await supabase.from('user_favourites').insert({ user_id: session!.user.id, entity_type: type, entity_id: id });
    favQ.reload();
  };
  const Star = ({ type, id }: { type: 'team' | 'competition' | 'player'; id: string }) => (
    <Pressable onPress={() => toggleFav(type, id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={favs.has(`${type}:${id}`) ? 'Remove favourite' : 'Add favourite'}>
      <Text style={{ fontSize: 20, color: favs.has(`${type}:${id}`) ? colors.gold : colors.border }}>★</Text>
    </Pressable>
  );
  const empty = r && !r.teams.length && !r.competitions.length && !r.players.length;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Field label="Search" value={q} onChangeText={setQ} placeholder="Team, player or competition" autoFocus autoCorrect={false} />
      {empty ? <Empty title="No matches" /> : null}
      {r?.fixtures.length ? <Text style={[s.label, { marginTop: space(2) }]}>Upcoming matches</Text> : null}
      {r?.fixtures.map((f) => <Link key={f.id} href={`/fixture/${f.id}`} asChild><Pressable><Card><Text style={{ fontWeight: '700' }}>{f.home.name} vs {f.away.name}</Text><Text style={s.muted}>{kickoff(f.kickoff_at)}</Text></Card></Pressable></Link>)}
      {r?.teams.length ? <Text style={s.label}>Teams</Text> : null}
      {r?.teams.map((t) => <Card key={t.id} style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.body}>{t.name}</Text><Star type="team" id={t.id} /></Card>)}
      {r?.competitions.length ? <Text style={s.label}>Competitions</Text> : null}
      {r?.competitions.map((c) => <Card key={c.id} style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.body}>{c.name}{c.country_code ? ` (${c.country_code})` : ''}</Text><Star type="competition" id={c.id} /></Card>)}
      {r?.players.length ? <Text style={s.label}>Players</Text> : null}
      {r?.players.map((p) => <Card key={p.id} style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.body}>{p.name}{p.position ? ` · ${p.position}` : ''}</Text><Star type="player" id={p.id} /></Card>)}
    </ScrollView>
  );
}
