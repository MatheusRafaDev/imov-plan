import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import Cookies from 'js-cookie';
import { usePlanStore } from '@/store/usePlanStore';
import { parseBackendDate, toLocalDateIso, getBrasiliaToday } from '@/utils/dates';

function obterIdUsuario(): string | null {
  const cookieUsuario = Cookies.get("user");
  if (!cookieUsuario) return null;
  try {
    return JSON.parse(cookieUsuario).id ?? null;
  } catch {
    return null;
  }
}

export function formatarDataCheckpoint(value?: string | null): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) {
      return isoMatch[1];
    }
    if (trimmed) {
      const parsed = toLocalDateIso(trimmed);
      if (parsed) return parsed;
    }
  }
  return null;
}

export function mapDraftToStore(draftData: any) {
  return {
    objetivo: draftData.objetivo ? {
      nomePlano: draftData.objetivo.nomePlano,
      valorImovel: draftData.objetivo.valorImovel,
      percentualEntrada: draftData.objetivo.percentualEntrada,
      percentualCustosExtras: draftData.objetivo.percentualCustosExtras,
      metaGeral: draftData.objetivo.metaGeral,
      valorJaGuardado: draftData.objetivo.valorJaGuardado,
      taxaCdiAnual: draftData.objetivo.taxaCdiAnual,
      percentualCdi: draftData.objetivo.percentualCdi,
      prazoMaxMeses: draftData.objetivo.prazoMaxMeses,
      dataInicio: parseBackendDate(draftData.objetivo.dataInicio) ?? new Date(),
      tipoInvestimento: draftData.objetivo.tipoInvestimento,
      estado: draftData.objetivo.estado || undefined,
      cidade: draftData.objetivo.cidade || undefined,
    } : null,
    pessoas: (draftData.pessoas || []).map((p: any) => ({
      id: p.id,
      nome: p.nome,
      renda_mensal: p.renda_mensal,
      renda_complementar: p.renda_complementar,
      gastos_mensais: p.gastos_mensais,
      usar_gastos_detalhados: p.usar_gastos_detalhados,
      gastos_detalhados: p.gastos_detalhados || [],
      aporte_mensal: p.aporte_mensal,
      meta_individual: p.meta_individual,
      diaAporte: p.diaAporte !== undefined && p.diaAporte !== null ? Number(p.diaAporte) : 5,
      valorInicial: p.valorInicial,
      tipoInvestimento: p.tipoInvestimento,
      valorAtual: p.valorAtual ?? null,
      dataValorAtual: p.dataValorAtual ?? null,
    })),
    bancoEscolhido: draftData.bancoEscolhido || null,
    aportesExtras: (draftData.aportesExtras || []).map((a: any) => ({
      ...a,
      tipo: ((a.tipo ? String(a.tipo).toLowerCase() : "aporte") === "retirada" ? "retirada" : "aporte") as "aporte" | "retirada",
      motivo: a.motivo || undefined,
      revertido: Boolean(a.revertido),
      revertidoEm: a.revertidoEm || undefined,
      pessoaId: a.pessoaId || a.participanteId || undefined,
      pessoaNome: a.pessoaNome || undefined,
      valor: Number(a.valor) || 0,
      origem: a.origem || "",
      data: a.data
        ? typeof a.data === "string"
          ? (a.data.includes("T") ? toLocalDateIso(a.data) ?? a.data.slice(0, 10) : a.data)
          : toLocalDateIso(a.data) ?? getBrasiliaToday().dataStr
        : getBrasiliaToday().dataStr,
    })),
    aportesRegularesEditados: draftData.aportesRegularesEditados || {},
    aportesRegularesEditadosPorPessoa: draftData.aportesRegularesEditadosPorPessoa || {},
    mesesConcluidos: draftData.mesesConcluidos || [],
    diaDoAporte: draftData.pessoas?.[0]?.diaAporte !== undefined && draftData.pessoas?.[0]?.diaAporte !== null
      ? Number(draftData.pessoas[0].diaAporte)
      : 5,
  };
}

export function formatDraftPayload(payload: {
  objetivo?: any;
  pessoas?: any[];
  bancoEscolhido?: any;
  aportesExtras?: any[];
  aportesRegularesEditados?: Record<number | string, number>;
  aportesRegularesEditadosPorPessoa?: Record<string, Record<number | string, number>>;
  mesesConcluidos?: any[];
}) {
  return {
    objetivo: payload.objetivo ? {
      valorImovel: Number(payload.objetivo.valorImovel) || 0,
      percentualEntrada: Number(payload.objetivo.percentualEntrada) || 0,
      percentualCustosExtras: Number(payload.objetivo.percentualCustosExtras) || 0,
      metaGeral: Number(payload.objetivo.metaGeral) || 0,
      valorJaGuardado: Number(payload.objetivo.valorJaGuardado) || 0,
      taxaCdiAnual: payload.objetivo.taxaCdiAnual !== undefined && payload.objetivo.taxaCdiAnual !== null ? Number(payload.objetivo.taxaCdiAnual) : 10.5,
      percentualCdi: payload.objetivo.percentualCdi !== undefined && payload.objetivo.percentualCdi !== null ? Number(payload.objetivo.percentualCdi) : 100,
      prazoMaxMeses: Number(payload.objetivo.prazoMaxMeses) || 0,
      dataInicio: payload.objetivo.dataInicio ? (() => {
        const d = parseBackendDate(payload.objetivo.dataInicio);
        if (!d) return null;
        const y = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, "0");
        return `${y}-${mo}-01`;
      })() : null,
      nomePlano: payload.objetivo.nomePlano || "Imóvel",
      tipoInvestimento: payload.objetivo.tipoInvestimento || "",
      estado: payload.objetivo.estado || undefined,
      cidade: payload.objetivo.cidade || undefined,
    } : null,
    pessoas: payload.pessoas !== undefined ? (payload.pessoas || []).map((p: any) => {
      const hasExplicitValorAtual = p.valorAtual !== undefined && p.valorAtual !== null && p.valorAtual !== "";
      const checkpointDate = formatarDataCheckpoint(p.dataValorAtual);
      return {
        id: p.id,
        nome: p.nome || "",
        renda_mensal: Number(p.renda_mensal) || 0,
        renda_complementar: Number(p.renda_complementar) || 0,
        gastos_mensais: Number(p.gastos_mensais) || 0,
        usar_gastos_detalhados: Boolean(p.usar_gastos_detalhados),
        gastos_detalhados: (p.gastos_detalhados || []).map((g: any) => ({
          id: g.id,
          nome: g.nome || "",
          valor: Number(g.valor) || 0,
          categoria: g.categoria || "",
        })),
        aporte_mensal: Number(p.aporte_mensal) || 0,
        meta_individual: Number(p.meta_individual) || 0,
        diaAporte: p.diaAporte !== undefined && p.diaAporte !== null && p.diaAporte !== "" ? Number(p.diaAporte) : 5,
        valorInicial: Number(p.valorInicial) || 0,
        tipoInvestimento: p.tipoInvestimento || undefined,
        valorAtual: hasExplicitValorAtual ? Number(p.valorAtual) : null,
        dataValorAtual: checkpointDate ?? (hasExplicitValorAtual ? getBrasiliaToday().dataStr : null),
      };
    }) : undefined,
    bancoEscolhido: payload.bancoEscolhido ? {
      id: payload.bancoEscolhido.id,
      nome: payload.bancoEscolhido.nome || "",
      taxa: Number(payload.bancoEscolhido.taxa) || 0,
    } : null,
    aportesExtras: payload.aportesExtras !== undefined ? (payload.aportesExtras || []).map((a: any) => ({
      data: a.data || getBrasiliaToday().dataStr,
      valor: Number(a.valor) || 0,
      origem: a.origem || "",
      pessoaNome: a.pessoaNome || undefined,
      pessoaId: a.pessoaId || undefined,
      tipo: (a.tipo ? String(a.tipo).toLowerCase() : "aporte") === "retirada" ? "retirada" : "aporte",
      motivo: a.motivo || undefined,
      revertido: Boolean(a.revertido),
      revertidoEm: a.revertidoEm || undefined,
    })) : undefined,
    aportesRegularesEditados: Object.fromEntries(
      Object.entries(payload.aportesRegularesEditados || {})
        .filter(([k, v]) => !isNaN(Number(k)) && !isNaN(Number(v)))
        .map(([k, v]) => [Number(k), Number(v)])
    ),
    aportesRegularesEditadosPorPessoa: Object.fromEntries(
      Object.entries(payload.aportesRegularesEditadosPorPessoa || {})
        .map(([pid, mesMap]) => [
          pid,
          Object.fromEntries(
            Object.entries(mesMap || {})
              .filter(([k, v]) => !isNaN(Number(k)) && !isNaN(Number(v)))
              .map(([k, v]) => [Number(k), Number(v)])
          )
        ])
    ),
    mesesConcluidos: (payload.mesesConcluidos || []).map((m: any) => Number(m)).filter((m: number) => !isNaN(m)),
  };
}

export function usePlanDraft(planoId: string | null) {
  const usuarioId = obterIdUsuario();
  const hydrate = usePlanStore((state) => state.hydrate);
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['planDraft', planoId || usuarioId],
    queryFn: async () => {
      const currentUsuarioId = obterIdUsuario();
      let draftData = null;

      try {
        if (planoId) {
          const { data, status } = await api.get(`/plano/draft/${planoId}`);
          // 200 com dados: plano encontrado
          // 204 No Content: plano existe mas sem dados (tratado como null)
          if ((status === 200 || status === 204) && data) {
            draftData = data;
          }
        } else if (currentUsuarioId) {
          const { data, status } = await api.get(`/plano/user/${currentUsuarioId}`);
          // 200 com dados: draft encontrado para o usuário
          // 204 No Content: usuário autenticado mas ainda não tem plano
          if ((status === 200 || status === 204) && data) {
            draftData = data;
          }
        }
      } catch (error: any) {
        const status = error?.response?.status;
        // 404: plano/usuário não encontrado — usuário novo, tratar como "sem draft"
        // 403/401: problema de autorização — não criar dados, apenas retornar null
        if (status === 404 || status === 403 || status === 401) {
          return null;
        }
        // Erros de timeout (504), indisponibilidade (502, 500) ou rede
        console.error('[usePlanDraft] Falha ao carregar draft do backend (Status: ' + status + '). Abortando para proteger os dados.', error?.message);
        throw error; // Propaga o erro para ser capturado pelo ErrorBoundary ou React Query
      }

      if (draftData && draftData.id && !planoId) {
        queryClient.setQueryData(['planDraft', draftData.id], draftData);
      }

      return draftData;
    },
    enabled: !!planoId || !!usuarioId,
    retry: 1, // Tenta 1 vez a mais para caso o backend acorde ou erro de rede simples
    throwOnError: (error: any) => {
      const status = error?.response?.status;
      return status !== 404 && status !== 403 && status !== 401;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  useEffect(() => {
    const draftData = query.data;
    if (!draftData) return;
    if (planoId && draftData.id && draftData.id !== planoId) return;

    const currentState = usePlanStore.getState();
    if (currentState.hydratedDraftData === draftData) return;

    const mappedData = mapDraftToStore(draftData);
    const lastSavedDraftPayloadStr = JSON.stringify(formatDraftPayload(mappedData));

    hydrate({
      ...mappedData,
      ...(draftData.id ? { planoId: draftData.id } : {}),
      lastSavedDraftPayloadStr,
      hydratedDraftData: draftData,
    });
  }, [query.data, planoId, hydrate]);

  return query;
}

export function useSaveDraft() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ planoId, payload }: { planoId: string | null; payload: any }) => {
      if (planoId) {
        try {
          await api.put(`/plano/draft/${planoId}`, payload);
          return planoId;
        } catch (error: any) {
          const status = error?.response?.status;
          if (status === 404) {
            console.warn('[useSaveDraft] Plano não encontrado (404). Abortando autosave para não sobrescrever dados deletados em outra aba.');
            throw new Error("Plano não existe mais.");
          }
          // Outros erros (401, 500, rede): propagar para o caller lidar
          throw error;
        }
      } else {
        const currentUsuarioId = obterIdUsuario();
        if (!currentUsuarioId) {
          return null; // Usuário não autenticado, não chamar a API
        }
        const { data } = await api.post(`/plano/draft-for-user?usuarioId=${currentUsuarioId}`);
        if (data?.id) {
          await api.put(`/plano/draft/${data.id}`, payload);
          return data.id;
        }
        return null;
      }
    },
    onSuccess: (newPlanoId, variables) => {
      const currentUsuarioId = obterIdUsuario();
      const resolvedPlanoId = newPlanoId || variables.planoId;

      if (resolvedPlanoId && usePlanStore.getState().planoId === null) {
        usePlanStore.getState().hydrate({ planoId: resolvedPlanoId });
      }

      const cacheKeyId = resolvedPlanoId || currentUsuarioId;
      if (cacheKeyId && variables?.payload) {
        let mergedCacheValue: any = null;
        queryClient.setQueryData(['planDraft', cacheKeyId], (old: any) => {
          const base = old || (resolvedPlanoId ? { id: resolvedPlanoId } : {});
          const p = variables.payload;
          mergedCacheValue = {
            ...base,
            ...(resolvedPlanoId ? { id: resolvedPlanoId } : {}),
            ...(p.objetivo !== undefined ? {
              objetivo: p.objetivo ? { ...(base.objetivo || {}), ...p.objetivo } : null,
            } : {}),
            ...(p.pessoas !== undefined ? { pessoas: p.pessoas } : {}),
            ...(p.bancoEscolhido !== undefined ? { bancoEscolhido: p.bancoEscolhido } : {}),
            ...(p.aportesExtras !== undefined ? { aportesExtras: p.aportesExtras } : {}),
            ...(p.aportesRegularesEditados !== undefined ? { aportesRegularesEditados: p.aportesRegularesEditados } : {}),
            ...(p.aportesRegularesEditadosPorPessoa !== undefined ? { aportesRegularesEditadosPorPessoa: p.aportesRegularesEditadosPorPessoa } : {}),
            ...(p.mesesConcluidos !== undefined ? { mesesConcluidos: p.mesesConcluidos } : {}),
          };
          return mergedCacheValue;
        });

        if (mergedCacheValue && usePlanStore.getState().planoId === resolvedPlanoId) {
          usePlanStore.getState().hydrate({ hydratedDraftData: mergedCacheValue });
        }
      }

      if (currentUsuarioId) {
        queryClient.invalidateQueries({ queryKey: ['planos', currentUsuarioId] });
      }
    },
  });
}
