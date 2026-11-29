import { Router } from "express";
import {
  searchTmdbHandler,
  listCatalog,
  listCatalogAdmin,
  getCatalogItem,
  createCatalogItem,
  updateCatalogItem,
  deleteCatalogItem,
} from "../controllers/catalogController";
import { protect, optionalProtect } from "../middleware/auth";
import { requireAdmin } from "../middleware/requireAdmin";

const router = Router();

// PÚBLICO: catálogo publicado (grade de capas), sem login
router.get("/", listCatalog);

// ADMIN (definido antes de /:id) — só e-mails em ADMIN_EMAILS
router.get("/tmdb", protect, requireAdmin, searchTmdbHandler);
router.get("/admin", protect, requireAdmin, listCatalogAdmin);
router.post("/", protect, requireAdmin, createCatalogItem);
router.patch("/:id", protect, requireAdmin, updateCatalogItem);
router.delete("/:id", protect, requireAdmin, deleteCatalogItem);

// PÚBLICO: detalhe do título. Metadados sempre; o vídeo só volta se o usuário
// tiver assinatura ativa (optionalProtect popula o userId quando logado).
router.get("/:id", optionalProtect, getCatalogItem);

export default router;
