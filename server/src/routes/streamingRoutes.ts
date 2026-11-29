import { Router } from "express";
import {
  getStreamingConfig,
  getMyStreaming,
  getStreamingAccess,
  subscribeStreaming,
  cancelStreaming,
  refreshStreamingStatus,
} from "../controllers/streamingController";
import { protect } from "../middleware/auth";

const router = Router();

// PUBLICO: catalogo + preco, sem login (ver os filmes/series sem conta)
router.get("/config", getStreamingConfig);

// estado da assinatura de streaming do usuario (paywall x player)
router.get("/me", protect, getMyStreaming);
// URL do catalogo — so libera se a assinatura estiver ativa
router.get("/access", protect, getStreamingAccess);
// assinar / cancelar / reconciliar status
router.post("/subscribe", protect, subscribeStreaming);
router.post("/cancel", protect, cancelStreaming);
router.post("/refresh", protect, refreshStreamingStatus);

export default router;
