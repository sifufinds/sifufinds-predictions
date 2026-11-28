import { createContext, useContext, useState, type ReactNode } from 'react';

export interface SlipLeg { predictionId: string; fixtureId: string; label: string; fixture: string; probability: number; odds: number | null }
interface Slip { legs: SlipLeg[]; toggle: (l: SlipLeg) => void; has: (id: string) => boolean; clear: () => void }
const Ctx = createContext<Slip>({ legs: [], toggle: () => {}, has: () => false, clear: () => {} });

export function SlipProvider({ children }: { children: ReactNode }) {
  const [legs, setLegs] = useState<SlipLeg[]>([]);
  const toggle = (l: SlipLeg) => setLegs((x) => (x.some((y) => y.predictionId === l.predictionId) ? x.filter((y) => y.predictionId !== l.predictionId) : x.length >= 12 ? x : [...x, l]));
  return <Ctx.Provider value={{ legs, toggle, has: (id) => legs.some((l) => l.predictionId === id), clear: () => setLegs([]) }}>{children}</Ctx.Provider>;
}
export const useSlip = () => useContext(Ctx);
