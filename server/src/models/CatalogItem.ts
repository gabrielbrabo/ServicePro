import { Schema, model, Document, Types } from "mongoose";

// Um item do catalogo do Cinema (filme ou serie). Os METADADOS (capa, sinopse,
// ano, generos, nota) vem do TMDB (API publica). O VIDEO em si e uma URL que o
// operador fornece — ele sobe/hospeda manualmente os titulos que tem licenca.
//
// OBS. DE DIREITO: o operador declarou ter licenca dos titulos que publica. O
// codigo nao verifica isso; publicar conteudo sem direito e infracao autoral.

export interface IEpisode {
  season: number;
  episode: number;
  title: string;
  videoUrl: string;
}

export interface ICatalogItem extends Document {
  _id: Types.ObjectId;
  type: "movie" | "series";
  tmdbId: number;
  title: string;
  originalTitle: string;
  overview: string;
  posterUrl: string;
  backdropUrl: string;
  year: string;
  genres: string[];
  voteAverage: number;
  runtime: number; // minutos (filme)
  // filme: a URL do video. serie: usa episodes[].
  videoUrl: string;
  episodes: IEpisode[];
  published: boolean;
  order: number; // ordenacao manual no catalogo (maior aparece antes)
  createdBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const episodeSchema = new Schema<IEpisode>(
  {
    season: { type: Number, default: 1, min: 0 },
    episode: { type: Number, default: 1, min: 0 },
    title: { type: String, default: "" },
    videoUrl: { type: String, default: "" },
  },
  { _id: true }
);

const catalogItemSchema = new Schema<ICatalogItem>(
  {
    type: { type: String, enum: ["movie", "series"], required: true },
    tmdbId: { type: Number, default: 0, index: true },
    title: { type: String, required: true },
    originalTitle: { type: String, default: "" },
    overview: { type: String, default: "" },
    posterUrl: { type: String, default: "" },
    backdropUrl: { type: String, default: "" },
    year: { type: String, default: "" },
    genres: { type: [String], default: [] },
    voteAverage: { type: Number, default: 0 },
    runtime: { type: Number, default: 0 },
    videoUrl: { type: String, default: "" },
    episodes: { type: [episodeSchema], default: [] },
    published: { type: Boolean, default: false, index: true },
    order: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

export const CatalogItem = model<ICatalogItem>(
  "CatalogItem",
  catalogItemSchema
);
