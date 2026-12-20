using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ImovPlan.Domain.Entities;

namespace ImovPlan.Domain.Interfaces
{
    public static class ParticipanteRepositoryExtensions
    {
        public static async Task<IReadOnlyList<Participante>> ResolverDoPlanoAsync(
            this IParticipanteRepository repository,
            Planejamento planejamento,
            Func<Planejamento, Task>? persistirCorrecao = null)
        {
            ArgumentNullException.ThrowIfNull(repository);
            ArgumentNullException.ThrowIfNull(planejamento);

            var ids = planejamento.ParticipantesIds ?? new List<string>();
            var encontrados = new Dictionary<string, Participante>(StringComparer.Ordinal);
            foreach (var id in ids.Where(id => !string.IsNullOrWhiteSpace(id)).Distinct(StringComparer.Ordinal))
            {
                var participante = await repository.GetByIdAsync(id);
                if (PertenceAoPlano(participante, planejamento.Id)) encontrados[participante!.Id] = participante;
            }

            var porPlanejamento = await repository.GetByPlanejamentoIdAsync(planejamento.Id) ?? Enumerable.Empty<Participante>();
            foreach (var participante in porPlanejamento)
                if (PertenceAoPlano(participante, planejamento.Id) && !string.IsNullOrWhiteSpace(participante.Id))
                    encontrados.TryAdd(participante.Id, participante);

            var resolvidos = new List<Participante>();
            foreach (var id in ids.Where(id => !string.IsNullOrWhiteSpace(id)).Distinct(StringComparer.Ordinal))
                if (encontrados.Remove(id, out var participante)) resolvidos.Add(participante);
            resolvidos.AddRange(encontrados.Values.OrderBy(p => p.CreatedAt).ThenBy(p => p.Id, StringComparer.Ordinal));

            var idsResolvidos = resolvidos.Select(p => p.Id).ToList();
            var idsAtuais = ids.ToList();
            if (persistirCorrecao != null && !idsAtuais.SequenceEqual(idsResolvidos, StringComparer.Ordinal))
            {
                planejamento.ParticipantesIds = idsResolvidos;
                await persistirCorrecao(planejamento);
            }
            return resolvidos;
        }

        private static bool PertenceAoPlano(Participante? participante, string planejamentoId) =>
            participante != null && !string.IsNullOrWhiteSpace(participante.Id) &&
            string.Equals(participante.PlanejamentoId, planejamentoId, StringComparison.Ordinal);
    }
}
