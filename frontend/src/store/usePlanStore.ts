import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SimInput, Aporte, CenarioSimulacao } from '@/lib/finance';
import type { Pessoa, Banco } from '@/context/PlanContext';

export type CenarioCompra = "entrada" | "pronto" | "planta";

interface PlanState {
  planoId: string | null;
  objetivo: Partial<SimInput> | null;
  pessoas: Pessoa[];
  aportesExtras: Aporte[];
  bancoEscolhido: Banco | null;
  cenario: CenarioCompra;
  cenarioSimulacao: CenarioSimulacao;
  aportesRegularesEditados: Record<number, number>;
  aportesRegularesEditadosPorPessoa: Record<string, Record<number, number>>;
  mesesConcluidos: number[];
  diaDoAporte: number;
  diasDoAportePorMes: Record<number, number>;
  lastCalculatedPayloadStr: string | null;
  lastSavedDraftPayloadStr: string | null;
  hydratedDraftData: unknown | null;

  // Setters
  setObjetivo: (objetivo: Partial<SimInput> | null | ((prev: Partial<SimInput> | null) => Partial<SimInput> | null)) => void;
  setPlanoId: (planoId: string | null) => void;
  setPessoas: (pessoas: Pessoa[] | ((prev: Pessoa[]) => Pessoa[])) => void;
  setAportesExtras: (aportes: Aporte[] | ((prev: Aporte[]) => Aporte[])) => void;
  setBancoEscolhido: (banco: Banco | null | ((prev: Banco | null) => Banco | null)) => void;
  setCenario: (cenario: CenarioCompra | ((prev: CenarioCompra) => CenarioCompra)) => void;
  setCenarioSimulacao: (cenario: CenarioSimulacao | ((prev: CenarioSimulacao) => CenarioSimulacao)) => void;
  setAportesRegularesEditados: (aportes: Record<number, number> | ((prev: Record<number, number>) => Record<number, number>)) => void;
  setAportesRegularesEditadosPorPessoa: (aportes: Record<string, Record<number, number>> | ((prev: Record<string, Record<number, number>>) => Record<string, Record<number, number>>)) => void;
  setMesesConcluidos: (meses: number[] | ((prev: number[]) => number[])) => void;
  setDiaDoAporte: (dia: number) => void;
  setDiaDoAporteMes: (mes: number, dia: number) => void;
  setLastCalculatedPayloadStr: (payloadStr: string | null) => void;
  setLastSavedDraftPayloadStr: (payloadStr: string | null) => void;

  // Bulk set (useful when hydrating from API)
  hydrate: (data: Partial<PlanState>) => void;
  
  // Reset state
  reset: () => void;
}

const initialState = {
  planoId: null as string | null,
  objetivo: null,
  pessoas: [],
  aportesExtras: [],
  bancoEscolhido: null,
  cenario: "entrada" as CenarioCompra,
  cenarioSimulacao: "realista" as CenarioSimulacao,
  aportesRegularesEditados: {},
  aportesRegularesEditadosPorPessoa: {},
  mesesConcluidos: [],
  diaDoAporte: 5,
  diasDoAportePorMes: {} as Record<number, number>,
  lastCalculatedPayloadStr: null as string | null,
  lastSavedDraftPayloadStr: null as string | null,
  hydratedDraftData: null as unknown | null,
};

export const usePlanStore = create<PlanState>()(
  persist(
    (set) => ({
      ...initialState,

      setPlanoId: (planoId) => set((state) => {
        if (state.planoId === planoId) return state;
        return {
          ...initialState,
          planoId,
        };
      }),
      setObjetivo: (update) => set((state) => ({
        objetivo: typeof update === 'function' ? update(state.objetivo) : update
      })),
      setPessoas: (update) => set((state) => ({
        pessoas: typeof update === 'function' ? update(state.pessoas) : update
      })),
      setAportesExtras: (update) => set((state) => ({
        aportesExtras: typeof update === 'function' ? update(state.aportesExtras) : update
      })),
      setBancoEscolhido: (update) => set((state) => ({
        bancoEscolhido: typeof update === 'function' ? update(state.bancoEscolhido) : update
      })),
      setCenario: (update) => set((state) => ({
        cenario: typeof update === 'function' ? update(state.cenario) : update
      })),
      setCenarioSimulacao: (update) => set((state) => ({
        cenarioSimulacao: typeof update === 'function' ? update(state.cenarioSimulacao) : update
      })),
      setAportesRegularesEditados: (update) => set((state) => ({
        aportesRegularesEditados: typeof update === 'function' ? update(state.aportesRegularesEditados) : update
      })),
      setAportesRegularesEditadosPorPessoa: (val) => set((state) => ({ aportesRegularesEditadosPorPessoa: typeof val === 'function' ? val(state.aportesRegularesEditadosPorPessoa) : val })),
      setMesesConcluidos: (val) => set((state) => ({ mesesConcluidos: typeof val === 'function' ? val(state.mesesConcluidos) : val })),
      setDiaDoAporte: (dia) => set({ diaDoAporte: dia }),
      setDiaDoAporteMes: (mes, dia) => set((state) => ({
        diasDoAportePorMes: { ...state.diasDoAportePorMes, [mes]: dia }
      })),
      setLastCalculatedPayloadStr: (val) => set({ lastCalculatedPayloadStr: val }),
      setLastSavedDraftPayloadStr: (val) => set({ lastSavedDraftPayloadStr: val }),

      hydrate: (data) => set((state) => ({ ...state, ...data })),
      
      reset: () => set(initialState),
    }),
    {
      name: 'imovplan-storage',
      partialize: (state) => ({ planoId: state.planoId, cenarioSimulacao: state.cenarioSimulacao }),
    }
  )
);
