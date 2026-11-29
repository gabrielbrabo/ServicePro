import { StreamingSubscription } from "../models/StreamingSubscription";
import { paymentsConfigured } from "../config/env";

// O usuario tem acesso ao streaming agora?
// Em DEV (sem gateway configurado) libera, igual ao resto do app, para testar a
// aba sem precisar pagar. Em producao, exige assinatura ativa (ou em teste
// dentro do prazo).
export async function isStreamingActive(
  userId: string | undefined | null
): Promise<boolean> {
  if (!userId) return false;
  if (!paymentsConfigured()) return true; // dev/noop: libera para teste

  const sub = await StreamingSubscription.findOne({ user: userId }).select(
    "status trialEndsAt currentPeriodEnd"
  );
  if (!sub) return false;
  if (sub.status === "active") return true;
  if (sub.status === "trialing") {
    return !sub.trialEndsAt || sub.trialEndsAt.getTime() > Date.now();
  }
  return false;
}
