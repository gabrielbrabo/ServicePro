import {
  SEGMENTS,
  SegmentKey,
  segmentLabel,
  isUnifiedSegment,
  UNIFIED_DESCRIPTION,
} from "./segments";

// O "plano" da assinatura é a ÁREA (segmento) do estabelecimento. Cada área tem
// seu preço em SEGMENTS[...].priceMonthly (config/segments.ts). Aqui só
// convertemos para o formato de plano usado pela cobrança (preço em centavos).
// Ciclo anual = 2 meses grátis (paga 10 meses).

export interface Plan {
  id: string; // = a chave do segmento (geral | beleza | saude)
  name: string;
  monthlyCents: number;
  description?: string;
}

export const PLANS: Record<string, Plan> = Object.fromEntries(
  (Object.keys(SEGMENTS) as SegmentKey[]).map((k) => {
    const s = SEGMENTS[k];
    return [
      k,
      {
        id: k,
        // teste de oferta: beleza/geral exibidos como uma area so
        name: segmentLabel(k) || s.label,
        monthlyCents: Math.round(s.priceMonthly * 100),
        description: isUnifiedSegment(k) ? UNIFIED_DESCRIPTION : s.description,
      } as Plan,
    ];
  })
) as Record<string, Plan>;

export const DEFAULT_PLAN_ID = "beleza";

// Plano SOLO: estabelecimento com SÓ o dono (sem outros funcionários nem
// secretária). Preço único mensal, mais barato que o plano de equipe. Para ter
// qualquer funcionário, o dono faz upgrade para o plano cheio pagando a
// diferença (nextSeatChargeNow do upgrade). Ciclo anual = 10x o mensal.
export const SOLO_MONTHLY_CENTS = 3999;

export function getPlan(id?: string | null): Plan | null {
  if (!id) return null;
  return PLANS[id] ?? null;
}

// preço base MENSAL (centavos) conforme o modo (solo = preço único; senão plano)
export function planMonthlyCents(plan: Plan, solo = false): number {
  return solo ? SOLO_MONTHLY_CENTS : plan.monthlyCents;
}

// preço final em centavos conforme o ciclo. anual = 10x o mensal (2 meses grátis)
export function priceForCycle(
  plan: Plan,
  cycle: "mensal" | "anual",
  solo = false
): number {
  const m = planMonthlyCents(plan, solo);
  return cycle === "anual" ? m * 10 : m;
}

// valor a cobrar AGORA ao subir do solo para o plano de equipe:
//  - mensal: a diferença de 1 mês (plano cheio − solo)
//  - anual: a diferença proporcional aos meses que faltam até a renovação
//    (mínimo 1), pois na próxima renovação o plano cheio já entra inteiro.
export function upgradeChargeNowCents(
  plan: Plan,
  cycle: "mensal" | "anual",
  currentPeriodEnd: Date | null
): number {
  const diffMonthly = Math.max(0, plan.monthlyCents - SOLO_MONTHLY_CENTS);
  if (cycle !== "anual") return diffMonthly;
  let months = 12;
  if (currentPeriodEnd) {
    const ms = currentPeriodEnd.getTime() - Date.now();
    months = Math.ceil(ms / (30 * 24 * 60 * 60 * 1000));
  }
  months = Math.min(12, Math.max(1, months));
  return diffMonthly * months;
}
