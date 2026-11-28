import { useCallback, useEffect, useState } from 'react';

interface State<T> { data: T | null; error: string | null; key: string | null }

/** Minimal async loader with refresh; errors are surfaced to the UI, never replaced by fake data. */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<State<T>>({ data: null, error: null, key: null });
  const [nonce, setNonce] = useState(0);
  const key = `${JSON.stringify(deps)}#${nonce}`;
  useEffect(() => {
    let cancelled = false;
    fn().then(
      (data) => { if (!cancelled) setState({ data, error: null, key }); },
      (e: unknown) => { if (!cancelled) setState((s) => ({ data: s.data, error: (e as Error)?.message ?? 'Something went wrong', key })); },
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data: state.data, error: state.error, loading: state.key !== key, reload };
}

export async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}
