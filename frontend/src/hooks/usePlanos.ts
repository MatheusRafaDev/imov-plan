import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import Cookies from 'js-cookie';
import type { PlanoResumo } from '@/context/PlanContext';

function obterIdUsuario(): string | null {
  const cookieUsuario = Cookies.get("user");
  if (!cookieUsuario) return null;
  try {
    return JSON.parse(cookieUsuario).id ?? null;
  } catch {
    return null;
  }
}

export function usePlanos(usuarioIdOverride?: string | null) {
  const usuarioId = usuarioIdOverride || obterIdUsuario();
  return useQuery({
    queryKey: ['planos', usuarioId],
    queryFn: async () => {
      if (!usuarioId) return [];
      const { data } = await api.get<PlanoResumo[]>(`/plano/user/${usuarioId}/todos`);
      return data;
    },
    enabled: !!usuarioId,
    retry: false,
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });
}

export function useCriarPlano() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const usuarioId = obterIdUsuario();
      if (!usuarioId) throw new Error("Usuário não autenticado");
      const { data } = await api.post(`/plano/user/${usuarioId}/novo`);
      return data.id as string;
    },
    onSuccess: (novoId) => {
      const usuarioId = obterIdUsuario();
      if (usuarioId) {
        queryClient.invalidateQueries({ queryKey: ['planos', usuarioId] });
      }
      if (novoId) {
        queryClient.removeQueries({ queryKey: ['planDraft', novoId] });
        queryClient.removeQueries({ queryKey: ['simulacao', novoId] });
      }
    },
  });
}

export function useExcluirPlano() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (planoId: string) => {
      await api.delete(`/plano/${planoId}`);
      return planoId;
    },
    onSuccess: (planoId) => {
      const usuarioId = obterIdUsuario();
      queryClient.removeQueries({ queryKey: ['planDraft', planoId] });
      queryClient.removeQueries({ queryKey: ['simulacao', planoId] });
      if (usuarioId) {
        queryClient.invalidateQueries({ queryKey: ['planos', usuarioId] });
      }
    },
  });
}

export function useRenomearPlano() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ planoId, novoNome }: { planoId: string; novoNome: string }) => {
      await api.patch(`/plano/${planoId}/nome`, JSON.stringify(novoNome), {
        headers: { 'Content-Type': 'application/json' }
      });
    },
    onMutate: async ({ planoId, novoNome }) => {
      const usuarioId = obterIdUsuario();
      await queryClient.cancelQueries({ queryKey: ['planos', usuarioId] });
      const previousPlanos = queryClient.getQueryData<PlanoResumo[]>(['planos', usuarioId]);

      if (previousPlanos) {
        queryClient.setQueryData<PlanoResumo[]>(['planos', usuarioId], (old) => 
          old?.map(plano => plano.id === planoId ? { ...plano, nomePlano: novoNome } : plano)
        );
      }

      return { previousPlanos, usuarioId };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousPlanos) {
        queryClient.setQueryData(['planos', context.usuarioId], context.previousPlanos);
      }
    },
    onSettled: (_data, _error, _variables, context) => {
      const usuarioId = context?.usuarioId || obterIdUsuario();
      if (usuarioId) {
        queryClient.invalidateQueries({ queryKey: ['planos', usuarioId] });
      }
    },
  });
}
