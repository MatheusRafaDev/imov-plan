"use client";

import React from "react";
import { BackendDetalheMensal, ChartDataPoint, SimulacaoSummary } from "@/types/simulacao";
import { Card } from "@/components/ui/card";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
  ReferenceDot,
} from "recharts";
import { formatCurrency } from "@/utils/formatters";
import { getParticipantColor } from "@/utils/participantColors";

interface InvestmentChartProps {
  data: ChartDataPoint[];
  summary: SimulacaoSummary | null;
  detalhesMensais?: BackendDetalheMensal[];
}

function formatDateLabel(isoDate: string): string {
  try {
    const d = new Date(isoDate.includes("T") ? isoDate : isoDate + "T12:00:00");
    return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  } catch {
    return isoDate;
  }
}

function formatAxisDate(isoDate: string): string {
  try {
    const match = String(isoDate).match(/^(\d{4})-(\d{2})/);
    if (match) {
      return `${match[2]}/${match[1].slice(2)}`;
    }
    const d = new Date(isoDate.includes("T") ? isoDate : isoDate + "T12:00:00Z");
    const year = d.getUTCFullYear().toString().slice(2);
    const month = (d.getUTCMonth() + 1).toString().padStart(2, "0");
    return `${month}/${year}`;
  } catch {
    return isoDate;
  }
}

interface TooltipPayloadItem {
  name: string;
  value: number;
  dataKey: string;
  payload?: ChartDataPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  detalhesMensais?: BackendDetalheMensal[];
}

function CustomTooltip({ active, payload, label, detalhesMensais = [] }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const dateLabel = label ? formatDateLabel(label) : "";
  const investidoItem = payload.find((p) => p.dataKey === "investido");
  const saldoItem = payload.find((p) => p.dataKey === "saldo");
  const lucro =
    investidoItem && saldoItem ? saldoItem.value - investidoItem.value : null;
  const mesAtual = payload[0]?.payload?.mes;
  const participantesMes = mesAtual != null
    ? detalhesMensais.find((d) => d.mes === mesAtual)?.participantes ?? []
    : [];

  return (
    <div
      style={{
        backgroundColor: "hsl(var(--card))",
        border: "1px solid hsl(var(--border))",
        borderRadius: "12px",
        padding: "12px 16px",
        boxShadow: "0 8px 24px -8px rgba(0,0,0,0.18)",
        minWidth: 230,
      }}
    >
      <p
        style={{
          color: "hsl(var(--foreground))",
          fontWeight: 600,
          fontSize: 13,
          marginBottom: 10,
          textTransform: "capitalize",
        }}
      >
        {dateLabel}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        {investidoItem && (
          <div style={{ display: "flex", justifyContent: "space-between", gap: 24, alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  width: 8, height: 8, borderRadius: "50%",
                  background: "hsl(var(--success))",
                  display: "inline-block",
                }}
              />
              <span style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Total Aportado</span>
            </div>
            <span style={{ color: "hsl(var(--foreground))", fontSize: 13, fontWeight: 500 }}>
              {formatCurrency(investidoItem.value)}
            </span>
          </div>
        )}
        {saldoItem && (
          <div style={{ display: "flex", justifyContent: "space-between", gap: 24, alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  width: 8, height: 8, borderRadius: "50%",
                  background: "hsl(var(--primary))",
                  display: "inline-block",
                }}
              />
              <span style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Patrimônio Total</span>
            </div>
            <span style={{ color: "hsl(var(--foreground))", fontSize: 13, fontWeight: 500 }}>
              {formatCurrency(saldoItem.value)}
            </span>
          </div>
        )}
        {lucro !== null && lucro > 0 && (
          <div
            style={{
              marginTop: 4,
              paddingTop: 8,
              borderTop: "1px solid hsl(var(--border))",
              display: "flex",
              justifyContent: "space-between",
              gap: 24,
              alignItems: "center",
            }}
          >
            <span style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>Rendimento Líquido</span>
            <span style={{ color: "hsl(var(--success))", fontSize: 13, fontWeight: 600 }}>
              +{formatCurrency(lucro)}
            </span>
          </div>
        )}
        {participantesMes.length > 0 && (
          <div
            style={{
              marginTop: 4,
              paddingTop: 8,
              borderTop: "1px solid hsl(var(--border))",
              display: "flex",
              flexDirection: "column",
              gap: 5,
            }}
          >
            <span style={{ color: "hsl(var(--muted-foreground))", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Por participante
            </span>
            {participantesMes.map((part, idx) => (
              <div key={part.participanteId} style={{ display: "flex", justifyContent: "space-between", gap: 20, alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: "50%",
                      background: getParticipantColor(idx).hex,
                      display: "inline-block",
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ color: "hsl(var(--muted-foreground))", fontSize: 12 }}>{part.nome || "Participante"}</span>
                </div>
                <span style={{ color: "hsl(var(--foreground))", fontSize: 12, fontWeight: 600 }}>
                  {formatCurrency(part.saldo)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export const InvestmentChart = React.memo(function InvestmentChart({ data, summary, detalhesMensais = [] }: InvestmentChartProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [initialDimensions, setInitialDimensions] = React.useState<{ width: number; height: number } | null>(null);

  React.useEffect(() => {
    if (!data?.length || !summary) return;

    let animId: number;
    const checkDim = () => {
      const width = containerRef.current?.clientWidth ?? 0;
      const height = containerRef.current?.clientHeight ?? 0;
      if (width > 0 && height > 0) {
        setInitialDimensions({ width, height });
      } else {
        animId = requestAnimationFrame(checkDim);
      }
    };
    animId = requestAnimationFrame(checkDim);
    return () => cancelAnimationFrame(animId);
  }, [data, summary]);

  if (!data || data.length === 0 || !summary) return null;

  // Mostrar ~6 ticks no eixo X sem poluir
  const step = Math.max(1, Math.floor(data.length / 6));
  const tickIndices = new Set<number>(
    data
      .map((_, i) => i)
      .filter((i) => i === 0 || i === data.length - 1 || i % step === 0)
  );

  return (
    <Card className="p-6 border-border/50 rounded-xl">
      {/* Header com legenda inline */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-5">
        <h3 className="font-display text-lg font-medium">Projeção de Crescimento</h3>
        <div className="flex items-center flex-wrap gap-4 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full inline-block bg-success" />
            Total Aportado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-primary inline-block" />
            Patrimônio Total
          </span>
        </div>
      </div>

      <div ref={containerRef} className="h-[240px] min-h-[240px] sm:h-[280px] sm:min-h-[280px] md:h-[320px] md:min-h-[320px] w-full min-w-0">
        {initialDimensions && (
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={100}
            minHeight={240}
            initialDimension={initialDimensions}
          >
            <AreaChart data={data} margin={{ top: 16, right: 8, left: 8, bottom: 0 }}>
            <defs>
              <linearGradient id="colorSaldo" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.22} />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="colorInvestido" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--success))" stopOpacity={0.25} />
                <stop offset="100%" stopColor="hsl(var(--success))" stopOpacity={0.01} />
              </linearGradient>
            </defs>

            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="hsl(var(--border))"
              strokeOpacity={0.6}
            />

            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={(props: any) => {
                const { x, y, payload, index } = props;
                if (!tickIndices.has(index)) return <g />;
                return (
                  <text
                    x={x}
                    y={y + 12}
                    textAnchor="middle"
                    fill="hsl(var(--muted-foreground))"
                    fontSize={11}
                  >
                    {formatAxisDate(payload.value)}
                  </text>
                );
              }}
            />

            <YAxis
              tickFormatter={(value: number) =>
                value >= 1_000_000
                  ? `R$ ${(value / 1_000_000).toFixed(1)}M`
                  : `R$ ${(value / 1000).toFixed(0)}k`
              }
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              width={60}
            />

            <Tooltip
              content={<CustomTooltip detalhesMensais={detalhesMensais} />}
              cursor={{ stroke: "hsl(var(--border))", strokeWidth: 1.5 }}
            />

            <ReferenceLine
              y={summary.totalNecessario}
              stroke="hsl(var(--destructive))"
              strokeDasharray="4 4"
              strokeOpacity={0.7}
              label={{
                value: `Meta: ${formatCurrency(summary.totalNecessario)}`,
                position: "insideTopLeft",
                fill: "hsl(var(--destructive))",
                fontSize: 11,
                opacity: 0.8,
              }}
            />

            {summary.atingiuMeta && (
              <ReferenceLine
                x={data.find((d) => d.mes === summary.mesesParaAtingir)?.label}
                stroke="hsl(var(--primary))"
                strokeDasharray="3 3"
                strokeOpacity={0.5}
              />
            )}

            {(() => {
              const now = new Date();
              const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
              const pontoAtual = data.find((d) => String(d.label).startsWith(currentYm));
              if (!pontoAtual) return null;
              return (
                <>
                  <ReferenceLine
                    x={pontoAtual.label}
                    stroke="hsl(var(--accent))"
                    strokeDasharray="3 3"
                    strokeOpacity={0.7}
                  />
                  <ReferenceDot
                    x={pontoAtual.label}
                    y={pontoAtual.saldo}
                    r={6}
                    fill="hsl(var(--accent))"
                    stroke="hsl(var(--card))"
                    strokeWidth={2}
                    label={{
                      value: "Hoje",
                      position: "top",
                      fill: "hsl(var(--accent))",
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  />
                </>
              );
            })()}

            <Area
              type="monotone"
              dataKey="investido"
              name="Total Aportado"
              stroke="hsl(var(--success))"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#colorInvestido)"
              dot={false}
              activeDot={{ r: 4, fill: "hsl(var(--success))", strokeWidth: 0 }}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="saldo"
              name="Patrimônio Total"
              stroke="hsl(var(--primary))"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#colorSaldo)"
              dot={false}
              activeDot={{ r: 4, fill: "hsl(var(--primary))", strokeWidth: 0 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
});
