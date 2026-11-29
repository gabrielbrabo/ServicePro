import { api } from "../lib/api";

export type StreamingStatus =
  | "none"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled";

export interface StreamingMe {
  enabled: boolean; // a aba esta ligada (ha catalogo configurado)
  paymentsEnabled: boolean;
  status: StreamingStatus;
  entitled: boolean; // pode assistir agora
  priceCents: number;
  billingCycle: "mensal" | "anual";
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface StreamingSubscribePayload {
  method?: "pix" | "cartao" | "boleto";
  cardToken?: string;
  card?: {
    holderName: string;
    number: string;
    expiryMonth: string;
    expiryYear: string;
    ccv: string;
  };
  cpfCnpj?: string;
  phone?: string;
}

export interface StreamingSubscribeResult {
  status: StreamingStatus;
  checkoutUrl: string | null;
  pixQrImage: string | null;
  pixCopiaECola: string | null;
}

export interface StreamingConfig {
  enabled: boolean; // a aba esta ligada (ha catalogo configurado)
  lumigoUrl: string; // URL do catalogo para o iframe/WebView
  priceCents: number;
  billingCycle: "mensal" | "anual";
}

const base = "/streaming";

export const streamingApi = {
  // PUBLICO: catalogo + preco, sem login
  config: () =>
    api.get<StreamingConfig>(`${base}/config`).then((r) => r.data),
  // estado da assinatura do usuario (paywall x player)
  me: () => api.get<StreamingMe>(`${base}/me`).then((r) => r.data),
  // URL do catalogo (so responde se estiver ativo)
  access: () =>
    api.get<{ url: string }>(`${base}/access`).then((r) => r.data.url),
  subscribe: (payload: StreamingSubscribePayload = {}) =>
    api
      .post<StreamingSubscribeResult>(`${base}/subscribe`, payload)
      .then((r) => r.data),
  cancel: () =>
    api
      .post<{ ok: boolean; status: StreamingStatus; cancelAtPeriodEnd: boolean }>(
        `${base}/cancel`
      )
      .then((r) => r.data),
  // confirma pagamento direto no gateway (sem depender do webhook)
  refresh: () =>
    api
      .post<{ status: StreamingStatus; currentPeriodEnd: string | null }>(
        `${base}/refresh`
      )
      .then((r) => r.data),
};
