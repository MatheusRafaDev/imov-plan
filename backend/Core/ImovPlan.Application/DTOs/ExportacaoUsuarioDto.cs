using System;
using System.Collections.Generic;
using ImovPlan.Domain.Entities;

namespace ImovPlan.Application.DTOs
{
    public class ExportacaoUsuarioDto
    {
        public string UsuarioId { get; set; } = string.Empty;
        public DateTime ExportadoEm { get; set; } = DateTime.UtcNow;
        public List<ExportacaoPlanoDto> Planos { get; set; } = new();
    }

    public class ExportacaoPlanoDto
    {
        public Planejamento Planejamento { get; set; } = new();
        public PlanoDraftDto? Rascunho { get; set; }
        public List<HistoricoAporte> HistoricoAportes { get; set; } = new();
        public List<HistoricoSimulacao> Simulacoes { get; set; } = new();
        public List<EvolucaoMensalSimulacao> EvolucaoMensal { get; set; } = new();
    }
}
