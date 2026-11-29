import { env } from "../config/env";

// The Movie Database (TMDB) — metadados de filmes/series (API publica).
// Usado SO para catalogar (capa, sinopse, ano, generos). Nao serve video.

const IMG = "https://image.tmdb.org/t/p";
const poster = (p?: string | null) => (p ? `${IMG}/w500${p}` : "");
const backdrop = (p?: string | null) => (p ? `${IMG}/w1280${p}` : "");
const yearOf = (d?: string) => (d && d.length >= 4 ? d.slice(0, 4) : "");

export function tmdbConfigured(): boolean {
  return !!env.streaming.tmdbApiKey;
}

export interface TmdbResult {
  tmdbId: number;
  type: "movie" | "series";
  title: string;
  originalTitle: string;
  overview: string;
  posterUrl: string;
  backdropUrl: string;
  year: string;
  voteAverage: number;
}

export interface TmdbDetails extends TmdbResult {
  genres: string[];
  runtime: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function tmdbGet(path: string, params: Record<string, string> = {}): Promise<any> {
  const qs = new URLSearchParams({
    api_key: env.streaming.tmdbApiKey,
    language: "pt-BR",
    ...params,
  }).toString();
  const resp = await fetch(`https://api.themoviedb.org/3${path}?${qs}`);
  if (!resp.ok) throw new Error(`TMDB ${resp.status}`);
  return resp.json();
}

// busca unificada (filmes + series) por texto
export async function tmdbSearch(query: string): Promise<TmdbResult[]> {
  if (!tmdbConfigured() || !query.trim()) return [];
  const data = await tmdbGet("/search/multi", {
    query,
    include_adult: "false",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const results: any[] = Array.isArray(data.results) ? data.results : [];
  return results
    .filter((r) => r.media_type === "movie" || r.media_type === "tv")
    .map((r) => ({
      tmdbId: r.id,
      type: r.media_type === "tv" ? "series" : "movie",
      title: r.title || r.name || "",
      originalTitle: r.original_title || r.original_name || "",
      overview: r.overview || "",
      posterUrl: poster(r.poster_path),
      backdropUrl: backdrop(r.backdrop_path),
      year: yearOf(r.release_date || r.first_air_date),
      voteAverage: r.vote_average || 0,
    }));
}

// detalhes de um titulo (generos, duracao) — usado ao salvar no catalogo
export async function tmdbDetails(
  tmdbId: number,
  type: "movie" | "series"
): Promise<TmdbDetails | null> {
  if (!tmdbConfigured()) return null;
  const d = await tmdbGet(type === "series" ? `/tv/${tmdbId}` : `/movie/${tmdbId}`);
  return {
    tmdbId: d.id,
    type,
    title: d.title || d.name || "",
    originalTitle: d.original_title || d.original_name || "",
    overview: d.overview || "",
    posterUrl: poster(d.poster_path),
    backdropUrl: backdrop(d.backdrop_path),
    year: yearOf(d.release_date || d.first_air_date),
    voteAverage: d.vote_average || 0,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    genres: Array.isArray(d.genres) ? d.genres.map((g: any) => g.name).filter(Boolean) : [],
    runtime:
      d.runtime ||
      (Array.isArray(d.episode_run_time) ? d.episode_run_time[0] : 0) ||
      0,
  };
}
