import { Schema, model, Document, Types } from "mongoose";

// Assinatura de STREAMING (B2C): UMA por usuario final (cliente). O cliente
// paga a propria assinatura para acessar o catalogo (Lumigo). E um produto A
// PARTE do app de agendamento — nao envolve estabelecimento nem comissao.
//
// OBS. DE DIREITO: este modulo pressupoe que ha contrato de REVENDA/
// REDISTRIBUICAO do conteudo (confirmado pelo operador). Sem esse direito, a
// revenda de conteudo de terceiros e ilegal — o codigo nao verifica isso.
export type StreamingStatus =
  | "none" // nunca assinou
  | "trialing" // periodo de teste
  | "active" // em dia
  | "past_due" // pagamento atrasado (dunning)
  | "canceled"; // cancelada

export interface IStreamingSubscription extends Document {
  _id: Types.ObjectId;
  user: Types.ObjectId; // assinante (cliente final)
  status: StreamingStatus;
  priceCents: number;
  billingCycle: "mensal" | "anual";
  // gateway
  provider: string; // "asaas" | "" (noop/dev)
  providerCustomerId: string;
  providerSubscriptionId: string;
  // datas do ciclo
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  canceledAt: Date | null;
  cancelAtPeriodEnd: boolean; // para de renovar, mantem acesso ate o fim
  // cartao salvo (exibicao)
  cardLast4: string;
  cardBrand: string;
  // ultimo evento de webhook aplicado (idempotencia leve)
  lastEventId: string;
  lastEventAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const streamingSubscriptionSchema = new Schema<IStreamingSubscription>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true, // uma assinatura de streaming por usuario
    },
    status: {
      type: String,
      enum: ["none", "trialing", "active", "past_due", "canceled"],
      default: "none",
      index: true,
    },
    priceCents: { type: Number, required: true, min: 0 },
    billingCycle: { type: String, enum: ["mensal", "anual"], default: "mensal" },
    provider: { type: String, default: "" },
    providerCustomerId: { type: String, default: "", index: true },
    providerSubscriptionId: { type: String, default: "", index: true },
    trialEndsAt: { type: Date, default: null },
    currentPeriodEnd: { type: Date, default: null },
    canceledAt: { type: Date, default: null },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    cardLast4: { type: String, default: "" },
    cardBrand: { type: String, default: "" },
    lastEventId: { type: String, default: "" },
    lastEventAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const StreamingSubscription = model<IStreamingSubscription>(
  "StreamingSubscription",
  streamingSubscriptionSchema
);
