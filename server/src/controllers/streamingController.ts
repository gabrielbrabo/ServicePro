import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { User } from "../models/User";
import { StreamingSubscription } from "../models/StreamingSubscription";
import { getPaymentProvider } from "../services/payments";
import { isStreamingActive } from "../utils/streamingActive";
import {
  env,
  paymentsConfigured,
  streamingConfigured,
} from "../config/env";

// GET /api/streaming/config — PUBLICO (sem login). Devolve o catalogo (URL) e o
// preco, para qualquer um ver os filmes/series. A conta so e exigida ao assinar.
export const getStreamingConfig = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  res.json({
    enabled: streamingConfigured(),
    lumigoUrl: env.streaming.lumigoUrl,
    priceCents: env.streaming.priceCents,
    billingCycle: "mensal",
  });
};

// GET /api/streaming/me — estado da assinatura de streaming do usuario logado.
// Usado pela aba para decidir entre paywall e player.
export const getMyStreaming = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const entitled = await isStreamingActive(req.userId);
    const sub = await StreamingSubscription.findOne({
      user: req.userId,
    }).select("status currentPeriodEnd cancelAtPeriodEnd");

    res.json({
      enabled: streamingConfigured(),
      paymentsEnabled: paymentsConfigured(),
      status: sub?.status || "none",
      entitled,
      priceCents: env.streaming.priceCents,
      billingCycle: "mensal",
      currentPeriodEnd: sub?.currentPeriodEnd || null,
      cancelAtPeriodEnd: sub?.cancelAtPeriodEnd || false,
    });
  } catch (err) {
    console.error("getMyStreaming:", err);
    res.status(500).json({ message: "Erro ao consultar streaming" });
  }
};

// GET /api/streaming/access — devolve a URL do catalogo SOMENTE se o usuario
// esta com a assinatura ativa. E o alvo do WebView/iframe da aba.
export const getStreamingAccess = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const entitled = await isStreamingActive(req.userId);
    if (!entitled) {
      res.status(403).json({ message: "Assinatura de streaming necessaria" });
      return;
    }
    if (!env.streaming.lumigoUrl) {
      res.status(503).json({ message: "Streaming nao configurado" });
      return;
    }
    res.json({ url: env.streaming.lumigoUrl });
  } catch (err) {
    console.error("getStreamingAccess:", err);
    res.status(500).json({ message: "Erro ao liberar acesso" });
  }
};

// POST /api/streaming/subscribe — cria a assinatura B2C do usuario.
// body: { method?, cardToken?, card?, cpfCnpj?, phone? }
// Produto a parte do agendamento: sem canal/estabelecimento e sem comissao.
export const subscribeStreaming = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const user = await User.findById(req.userId).select("name email");
    if (!user) {
      res.status(404).json({ message: "Usuario nao encontrado" });
      return;
    }

    const existing = await StreamingSubscription.findOne({ user: user._id });
    if (existing && existing.status === "active") {
      res.status(400).json({ message: "Voce ja tem uma assinatura ativa." });
      return;
    }

    const {
      method = "pix",
      cardToken,
      card,
      cpfCnpj,
      phone,
    } = (req.body || {}) as {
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
    };

    const provider = getPaymentProvider();
    const { customerId } = await provider.createCustomer({
      name: user.name,
      email: user.email,
      cpfCnpj,
      phone,
      externalRef: `streaming-user:${user._id}`,
    });

    const holderInfo =
      method === "cartao" && cpfCnpj
        ? {
            name: user.name,
            email: user.email,
            cpfCnpj,
            postalCode: "",
            addressNumber: "",
            phone: phone || "",
          }
        : undefined;

    const result = await provider.createSubscription({
      customerId,
      planId: "streaming",
      priceCents: env.streaming.priceCents,
      billingCycle: "mensal",
      method,
      cardToken,
      card,
      holderInfo,
      remoteIp: req.ip,
      externalRef: `streaming:${user._id}`,
    });

    const sub = existing || new StreamingSubscription({ user: user._id });
    sub.priceCents = env.streaming.priceCents;
    sub.billingCycle = "mensal";
    sub.provider = provider.name;
    sub.providerCustomerId = customerId;
    sub.providerSubscriptionId = result.subscriptionId;
    sub.status = result.status;
    sub.currentPeriodEnd = result.currentPeriodEnd;
    if (result.cardLast4) sub.cardLast4 = result.cardLast4;
    if (result.cardBrand) sub.cardBrand = result.cardBrand;
    await sub.save();

    res.json({
      status: sub.status,
      checkoutUrl: result.checkoutUrl || null,
      pixQrImage: result.pixQrImage || null,
      pixCopiaECola: result.pixCopiaECola || null,
    });
  } catch (err) {
    console.error("subscribeStreaming:", err);
    res
      .status(500)
      .json({ message: "Erro ao criar assinatura de streaming" });
  }
};

// POST /api/streaming/cancel — cancela no fim do periodo (mantem acesso ate la).
export const cancelStreaming = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const sub = await StreamingSubscription.findOne({ user: req.userId });
    if (!sub || !sub.providerSubscriptionId) {
      res.status(404).json({ message: "Assinatura nao encontrada" });
      return;
    }
    const provider = getPaymentProvider();
    await provider.cancelSubscription(
      sub.providerSubscriptionId,
      sub.currentPeriodEnd || undefined
    );
    sub.cancelAtPeriodEnd = true;
    sub.canceledAt = new Date();
    await sub.save();
    res.json({ ok: true, status: sub.status, cancelAtPeriodEnd: true });
  } catch (err) {
    console.error("cancelStreaming:", err);
    res.status(500).json({ message: "Erro ao cancelar assinatura" });
  }
};

// POST /api/streaming/refresh — reconcilia o status direto no gateway (fallback
// quando o webhook nao chega, ex.: testar sem URL publica).
export const refreshStreamingStatus = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const sub = await StreamingSubscription.findOne({ user: req.userId });
    if (!sub || !sub.providerSubscriptionId) {
      res.json({ status: sub?.status || "none" });
      return;
    }
    const provider = getPaymentProvider();
    if (provider.fetchStatus) {
      const info = await provider.fetchStatus(sub.providerSubscriptionId);
      if (info) {
        sub.status = info.status;
        sub.currentPeriodEnd = info.currentPeriodEnd;
        await sub.save();
      }
    }
    res.json({
      status: sub.status,
      currentPeriodEnd: sub.currentPeriodEnd,
    });
  } catch (err) {
    console.error("refreshStreamingStatus:", err);
    res.status(500).json({ message: "Erro ao atualizar status" });
  }
};
