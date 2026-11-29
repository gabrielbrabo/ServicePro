import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { CatalogItem } from "../models/CatalogItem";
import { tmdbSearch, tmdbDetails, tmdbConfigured } from "../services/tmdb";
import { isStreamingActive } from "../utils/streamingActive";

// GET /api/catalog/tmdb?q=  (admin) — busca metadados no TMDB
export const searchTmdbHandler = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    if (!tmdbConfigured()) {
      res
        .status(503)
        .json({ message: "TMDB não configurado (defina TMDB_API_KEY)" });
      return;
    }
    const results = await tmdbSearch(String(req.query.q || ""));
    res.json({ results });
  } catch (err) {
    console.error("searchTmdbHandler:", err);
    res.status(502).json({ message: "Erro ao consultar o TMDB" });
  }
};

// GET /api/catalog  (público) — itens publicados, só metadados (sem vídeo)
export const listCatalog = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const items = await CatalogItem.find({ published: true })
      .select(
        "type title overview posterUrl backdropUrl year genres voteAverage runtime"
      )
      .sort({ order: -1, createdAt: -1 });
    res.json({ items });
  } catch (err) {
    console.error("listCatalog:", err);
    res.status(500).json({ message: "Erro ao carregar o catálogo" });
  }
};

// GET /api/catalog/admin  (admin) — todos, inclusive não publicados, com vídeo
export const listCatalogAdmin = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const items = await CatalogItem.find().sort({ order: -1, createdAt: -1 });
    res.json({ items });
  } catch (err) {
    console.error("listCatalogAdmin:", err);
    res.status(500).json({ message: "Erro ao carregar o catálogo" });
  }
};

// GET /api/catalog/:id  (público) — metadados sempre; VÍDEO só para assinante
export const getCatalogItem = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const item = await CatalogItem.findById(req.params.id);
    if (!item || !item.published) {
      res.status(404).json({ message: "Não encontrado" });
      return;
    }
    const base = {
      _id: item._id,
      type: item.type,
      title: item.title,
      originalTitle: item.originalTitle,
      overview: item.overview,
      posterUrl: item.posterUrl,
      backdropUrl: item.backdropUrl,
      year: item.year,
      genres: item.genres,
      voteAverage: item.voteAverage,
      runtime: item.runtime,
      episodeCount: item.episodes.length,
    };
    const entitled = await isStreamingActive(req.userId);
    if (!entitled) {
      res.json({ item: base, locked: true });
      return;
    }
    res.json({
      item: { ...base, videoUrl: item.videoUrl, episodes: item.episodes },
      locked: false,
    });
  } catch (err) {
    console.error("getCatalogItem:", err);
    res.status(500).json({ message: "Erro ao carregar" });
  }
};

// POST /api/catalog  (admin) — cria um título no catálogo
export const createCatalogItem = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: any = req.body || {};
    const type: "movie" | "series" = b.type === "series" ? "series" : "movie";

    let meta = {
      tmdbId: Number(b.tmdbId) || 0,
      title: b.title || "",
      originalTitle: b.originalTitle || "",
      overview: b.overview || "",
      posterUrl: b.posterUrl || "",
      backdropUrl: b.backdropUrl || "",
      year: b.year || "",
      voteAverage: Number(b.voteAverage) || 0,
      genres: Array.isArray(b.genres) ? b.genres : [],
      runtime: Number(b.runtime) || 0,
    };

    // enriquece com detalhes do TMDB (gêneros/duração) quando possível
    if (meta.tmdbId && tmdbConfigured()) {
      try {
        const d = await tmdbDetails(meta.tmdbId, type);
        if (d) {
          meta = {
            ...meta,
            title: d.title || meta.title,
            originalTitle: d.originalTitle || meta.originalTitle,
            overview: d.overview || meta.overview,
            posterUrl: d.posterUrl || meta.posterUrl,
            backdropUrl: d.backdropUrl || meta.backdropUrl,
            year: d.year || meta.year,
            voteAverage: d.voteAverage || meta.voteAverage,
            genres: d.genres.length ? d.genres : meta.genres,
            runtime: d.runtime || meta.runtime,
          };
        }
      } catch {
        /* TMDB indisponível: mantém o que veio do front */
      }
    }

    if (!meta.title) {
      res.status(400).json({ message: "Título obrigatório" });
      return;
    }

    const item = await CatalogItem.create({
      type,
      ...meta,
      videoUrl: b.videoUrl || "",
      episodes: Array.isArray(b.episodes) ? b.episodes : [],
      published: b.published !== false,
      order: Number(b.order) || 0,
      createdBy: req.userId || null,
    });
    res.status(201).json({ item });
  } catch (err) {
    console.error("createCatalogItem:", err);
    res.status(500).json({ message: "Erro ao salvar o título" });
  }
};

// PATCH /api/catalog/:id  (admin)
export const updateCatalogItem = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: any = req.body || {};
    const item = await CatalogItem.findById(req.params.id);
    if (!item) {
      res.status(404).json({ message: "Não encontrado" });
      return;
    }
    const strFields = [
      "title",
      "overview",
      "posterUrl",
      "backdropUrl",
      "year",
      "videoUrl",
    ] as const;
    for (const f of strFields) {
      if (typeof b[f] === "string") item[f] = b[f];
    }
    if (Array.isArray(b.genres)) item.genres = b.genres;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (Array.isArray(b.episodes)) item.episodes = b.episodes as any;
    if (typeof b.published === "boolean") item.published = b.published;
    if (typeof b.order === "number") item.order = b.order;
    await item.save();
    res.json({ item });
  } catch (err) {
    console.error("updateCatalogItem:", err);
    res.status(500).json({ message: "Erro ao atualizar" });
  }
};

// DELETE /api/catalog/:id  (admin)
export const deleteCatalogItem = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    await CatalogItem.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    console.error("deleteCatalogItem:", err);
    res.status(500).json({ message: "Erro ao remover" });
  }
};
