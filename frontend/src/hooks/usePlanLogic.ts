import { useEffect, useMemo } from 'react';
import { usePlanStore } from '@/store/usePlanStore';
import { useSaveDraft, usePlanDraft, formatDraftPayload, formatarDataCheckpoint } from '@/hooks/usePlanDraft';
import { useCalcularSimulacao, useUltimaSimulacao } from '@/hooks/useSimulacao';
import { useDebouncedCallback } from 'use-debounce';
import { calcularSaldoAtual, calcularSaldoPlanejadoAtual } from '@/lib/saldoAtual';
import { getBrasiliaToday, toLocalDateIso } from '@/utils/dates';


// Fila global para serializar requisições de salvamento e evitar concorrência
let globalSaveQueue: Promise<any> = Promise.resolve();

// Registro global de canceladores de debounce entre instâncias de usePlanLogic
const pendingDebouncedCancellers = new Set<() => void>();

export function cancelPendingDebouncedSaves() {
  pendingDebouncedCancellers.forEach((cancel) => {
    try {
      cancel();
    } catch {
      // ignora erro no cancelamento
    }
  });
}

function normalizePatch(patch?: any) {
  if (
    patch &&
    (patch.valorImovel !== undefined || patch.nomePlano !== undefined || patch.percentualEntrada !== undefined) &&
    patch.objetivo === undefined
  ) {
    return { objetivo: patch };
  }
  return patch;
}

export function usePlanLogic() {
  const state = usePlanStore();
  const planoId = state.planoId;

  // 1. Data Fetching (Queries)
  const { isLoading: isDraftLoading, isError: isDraftError } = usePlanDraft(planoId);
  const { data: simulacaoData, isLoading: isSimulacaoLoading } = useUltimaSimulacao(planoId);
  
  // 3. Mutations
  const { mutateAsync: saveDraftMutation } = useSaveDraft();
  const { mutateAsync: calcularSimulacao, isPending: isCalculating } = useCalcularSimulacao();

  // 4. Combined Save Function with Debounce
  const saveDraftCore = async (patch?: any) => {
    try {
      const patchObj = normalizePatch(patch);

      if (patchObj?.objetivo) {
        usePlanStore.getState().setObjetivo(patchObj.objetivo);
      }

      const currentState = usePlanStore.getState();
      const targetPlanoId = currentState.planoId || planoId;
      const canSendCurrentPessoas =
        !isDraftLoading &&
        !isDraftError &&
        (!targetPlanoId || currentState.hydratedDraftData !== null || currentState.pessoas.length > 0);
      const payload = {
        objetivo: patchObj?.objetivo !== undefined ? patchObj.objetivo : currentState.objetivo,
        pessoas: patchObj?.pessoas !== undefined
          ? patchObj.pessoas
          : (canSendCurrentPessoas ? currentState.pessoas : undefined),
        bancoEscolhido: patchObj?.bancoEscolhido !== undefined ? patchObj.bancoEscolhido : currentState.bancoEscolhido,
        aportesExtras: patchObj?.aportesExtras !== undefined
          ? patchObj.aportesExtras
          : (currentState.aportesExtras.length > 0 ? currentState.aportesExtras : (isDraftLoading ? undefined : [])),
        aportesRegularesEditados: patchObj?.aportesRegularesEditados !== undefined ? patchObj.aportesRegularesEditados : currentState.aportesRegularesEditados,
        aportesRegularesEditadosPorPessoa: patchObj?.aportesRegularesEditadosPorPessoa !== undefined ? patchObj.aportesRegularesEditadosPorPessoa : currentState.aportesRegularesEditadosPorPessoa,
        mesesConcluidos: patchObj?.mesesConcluidos !== undefined ? patchObj.mesesConcluidos : currentState.mesesConcluidos,
      };
      
      // Format the payload to PlanoDraftPayload structure before sending
      const formattedPayload = formatDraftPayload(payload);

      const formattedPayloadStr = JSON.stringify(formattedPayload);
      if (formattedPayloadStr === currentState.lastSavedDraftPayloadStr) {
        console.log("[saveDraftCore] Nenhuma mudança no rascunho. Pulando salvamento.");
        return targetPlanoId;
      }

      return new Promise<string | null>((resolve) => {
        globalSaveQueue = globalSaveQueue.then(async () => {
          try {
            const savedId = await saveDraftMutation({ planoId: targetPlanoId, payload: formattedPayload });
            const expectedPlanoId = savedId || targetPlanoId;
            if (usePlanStore.getState().planoId === expectedPlanoId) {
              usePlanStore.getState().setLastSavedDraftPayloadStr(formattedPayloadStr);
            }
            resolve(savedId);
          } catch (error: any) {
            const status = error?.response?.status;
            if (status !== 401) {
              console.error('[saveDraftCore] Erro ao salvar draft:', status || error?.message, error?.response?.data);
            }
            resolve(null);
          }
        });
      });
    } catch (error: any) {
      console.error('[saveDraftCore] Erro na preparação do payload:', error?.message);
      return null;
    }
  };

  // Debounced save — lê sempre o estado mais recente da store para não sobrescrever edições mais novas
  const debouncedSaveDraft = useDebouncedCallback((scheduledPlanoId?: string | null) => {
    if (scheduledPlanoId !== undefined && usePlanStore.getState().planoId !== scheduledPlanoId) {
      return;
    }
    // Nunca persistir uma store vazia enquanto o rascunho está carregando ou falhou ao carregar.
    // O backend trata pessoas: [] como remoção de todos os participantes.
    if (isDraftLoading || isDraftError) {
      return;
    }
    saveDraftCore();
  }, 1000);

  useEffect(() => {
    const cancel = () => debouncedSaveDraft.cancel();
    pendingDebouncedCancellers.add(cancel);
    return () => {
      pendingDebouncedCancellers.delete(cancel);
    };
  }, [debouncedSaveDraft]);

  // Expose traditional saveDraft API
  const saveDraft = async (patch?: any) => {
    const normalizedPatch = normalizePatch(patch);
    // Optimistic update synchronously into Zustand
    if (normalizedPatch) {
      if (normalizedPatch.objetivo) {
        usePlanStore.getState().setObjetivo(normalizedPatch.objetivo);
      }
      usePlanStore.getState().hydrate(normalizedPatch);
    }
    const scheduledPlanoId = usePlanStore.getState().planoId;
    // Fire debounce reading latest store state
    debouncedSaveDraft(scheduledPlanoId);
  };

  const calcularBackend = async (planoIdOverride?: string | null, patchOverride?: any) => {
    if (patchOverride) {
      usePlanStore.getState().hydrate(patchOverride);
      usePlanStore.getState().setLastCalculatedPayloadStr("");
    }
    const currentState = usePlanStore.getState();
    const idToUse = planoIdOverride || currentState.planoId;
    if (!idToUse) {
      throw new Error("Plano ainda não está disponível para calcular a simulação.");
    }
    
    // Create the SimInput payload based on current state to match backend expectations
    const payload = {
      objetivoId: idToUse,
      taxaCDI: Number(currentState.objetivo?.taxaCdiAnual) > 0 ? Number(currentState.objetivo?.taxaCdiAnual) : undefined,
      percentualCdi: Number(currentState.objetivo?.percentualCdi) > 0 ? Number(currentState.objetivo?.percentualCdi) : undefined,
      valorImovel: currentState.objetivo?.valorImovel,
      percentualEntrada: currentState.objetivo?.percentualEntrada,
      percentualCustosExtras: currentState.objetivo?.percentualCustosExtras,
      metaGeral: currentState.objetivo?.metaGeral,
      tipoInvestimento: currentState.objetivo?.tipoInvestimento
        || currentState.pessoas[0]?.tipoInvestimento
        || "cdb_100",
      prazoMaxMeses: currentState.objetivo?.prazoMaxMeses,
      dataInicio: toLocalDateIso(currentState.objetivo?.dataInicio) ?? undefined,
      valorJaGuardado: currentState.objetivo?.valorJaGuardado,
      aportesMensais: currentState.pessoas.map((p) => {
        const hasExplicitValorAtual = p.valorAtual !== undefined && p.valorAtual !== null;
        const checkpointDate = formatarDataCheckpoint(p.dataValorAtual);
        // `valorAtual` is initialized with `valorInicial` for compatibility with
        // existing drafts. It only represents a checkpoint when the user has
        // actually reconciled a different balance; otherwise sending it with
        // today's date resets the projection in the current month.
        const hasCheckpoint =
          hasExplicitValorAtual &&
          checkpointDate != null &&
          Number(p.valorAtual) !== Number(p.valorInicial ?? 0);
        return {
          pessoaId: p.id,
          pessoaNome: p.nome,
          valor: p.aporte_mensal,
          ...(hasCheckpoint
            ? {
                valorAtual: Number(p.valorAtual),
                dataValorAtual: checkpointDate,
              }
            : {}),
        };
      }),
      aportesExtras: currentState.aportesExtras.map((a) => ({
        pessoaId: a.pessoaId || '',
        pessoaNome: a.pessoaNome || undefined,
        valor: Number(a.valor) || 0,
        data: toLocalDateIso(a.data) ?? a.data,
        origem: a.origem || 'Aporte Extra',
        tipo: (a.tipo ? String(a.tipo).toLowerCase() : "aporte") === "retirada" ? "retirada" : "aporte",
        motivo: a.motivo || undefined,
        revertido: Boolean(a.revertido),
        revertidoEm: a.revertidoEm ? (toLocalDateIso(a.revertidoEm) ?? undefined) : undefined,
      })),
      aportesRegularesEditados: currentState.aportesRegularesEditados,
      aportesRegularesEditadosPorPessoa: currentState.aportesRegularesEditadosPorPessoa,
      cenario: currentState.cenarioSimulacao || "realista"
    };

    const payloadStr = JSON.stringify(payload);
    if (!patchOverride && payloadStr === currentState.lastCalculatedPayloadStr) {
      console.log("[calcularBackend] Nenhuma mudança detectada. Pulando recalculo para poupar o backend.");
      return;
    }
    
    const res = await calcularSimulacao({ planoId: idToUse, payload });
    currentState.setLastCalculatedPayloadStr(payloadStr);
    return res;
  };

  const salvarPlano = async (patch?: any) => {
    // Cancela qualquer autosave pendente em qualquer instância para evitar sobrescrita
    cancelPendingDebouncedSaves();

    const normalizedPatch = normalizePatch(patch);

    if (normalizedPatch) {
      if (normalizedPatch.objetivo) {
        usePlanStore.getState().setObjetivo(normalizedPatch.objetivo);
      }
      usePlanStore.getState().hydrate(normalizedPatch);
    }
    return await saveDraftCore(normalizedPatch);
  };

  const tipoInvestimentoEfetivo =
    state.objetivo?.tipoInvestimento ||
    simulacaoData?.tipoInvestimento ||
    state.pessoas[0]?.tipoInvestimento ||
    "cdb_100";

  const { progressoAtual, progressoAtualPorPessoa } = useMemo(() => {
    const saldoAtual = calcularSaldoAtual({
      result: simulacaoData ?? null,
      pessoas: state.pessoas,
      extras: state.aportesExtras,
      tipoInvestimento: tipoInvestimentoEfetivo,
      mesesConcluidos: state.mesesConcluidos,
      hoje: getBrasiliaToday(),
      diaAportePadrao: state.diaDoAporte,
      diasDoAportePorMes: state.diasDoAportePorMes,
      valorJaGuardado: state.objetivo?.valorJaGuardado,
    });
    return {
      progressoAtual: saldoAtual.saldoTotal,
      progressoAtualPorPessoa: saldoAtual.saldoPorPessoa,
    };
  }, [state.objetivo, state.pessoas, state.mesesConcluidos, state.aportesExtras, state.diasDoAportePorMes, state.diaDoAporte, simulacaoData, tipoInvestimentoEfetivo]);

  const { saldoPlanejadoAtual, saldoPlanejadoAtualPorPessoa } = useMemo(() => {
    const saldoPlanejado = calcularSaldoPlanejadoAtual({
      result: simulacaoData ?? null,
      pessoas: state.pessoas,
      extras: state.aportesExtras,
      tipoInvestimento: tipoInvestimentoEfetivo,
      hoje: getBrasiliaToday(),
      diaAportePadrao: state.diaDoAporte,
      diasDoAportePorMes: state.diasDoAportePorMes,
    });
    return {
      saldoPlanejadoAtual: saldoPlanejado.saldoTotal,
      saldoPlanejadoAtualPorPessoa: saldoPlanejado.saldoPorPessoa,
    };
  }, [state.objetivo, state.pessoas, state.aportesExtras, state.diasDoAportePorMes, state.diaDoAporte, simulacaoData, tipoInvestimentoEfetivo]);

  return {
    ...state,
    planoId,
    backendData: simulacaoData,
    calculating: isCalculating || isSimulacaoLoading,
    isDraftLoading,
    isDraftError,
    saveDraft,
    salvarPlano,
    calcularBackend,
    progressoAtual,
    progressoAtualPorPessoa,
    saldoPlanejadoAtual,
    saldoPlanejadoAtualPorPessoa,
  };
}
