/** Lembretes de evento: minutos antes do início. Usado no formulário (navegador) e no servidor. */
export const OPCOES_LEMBRETE = [15, 30, 60, 180, 1440] as const;
export const MAX_LEMBRETES = 4;
export const MAX_MINUTOS = 10080; // até 7 dias antes

/** "15 minutos antes", "1 hora antes", "1 dia antes"… */
export function rotuloAntes(min: number): string {
  if (min >= 1440 && min % 1440 === 0) return min === 1440 ? "1 dia antes" : `${min / 1440} dias antes`;
  if (min >= 60 && min % 60 === 0) return min === 60 ? "1 hora antes" : `${min / 60} horas antes`;
  return `${min} minutos antes`;
}

/** Texto curto para o título da notificação: "em 30 minutos", "em 1 hora", "amanhã". */
export function rotuloEm(min: number): string {
  if (min === 1440) return "amanhã";
  if (min > 1440 && min % 1440 === 0) return `em ${min / 1440} dias`;
  if (min >= 60 && min % 60 === 0) return min === 60 ? "em 1 hora" : `em ${min / 60} horas`;
  return `em ${min} minutos`;
}

/** Limpa uma lista vinda do formulário: números inteiros válidos, sem repetir, no máximo MAX_LEMBRETES. */
export function limparLembretes(v: unknown): number[] {
  const lista = Array.isArray(v) ? v : [];
  const nums = lista.map((x) => Math.round(Number(x))).filter((n) => Number.isFinite(n) && n >= 1 && n <= MAX_MINUTOS);
  return [...new Set(nums)].sort((a, b) => b - a).slice(0, MAX_LEMBRETES);
}
