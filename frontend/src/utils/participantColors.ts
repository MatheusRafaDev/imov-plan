const PARTICIPANT_COLOR_TOKENS = [
  { dot: "bg-accent", bar: "bg-accent", hex: "hsl(var(--accent))" },
  { dot: "bg-teal-500", bar: "bg-teal-500", hex: "#14b8a6" },
  { dot: "bg-sky-500", bar: "bg-sky-500", hex: "#0ea5e9" },
  { dot: "bg-violet-500", bar: "bg-violet-500", hex: "#8b5cf6" },
] as const;

export function getParticipantColor(index: number) {
  return PARTICIPANT_COLOR_TOKENS[index % PARTICIPANT_COLOR_TOKENS.length];
}
