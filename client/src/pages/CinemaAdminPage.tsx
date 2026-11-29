import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageContainer } from "../components/NavBar";
import { useAuth } from "../context/AuthContext";
import {
  catalogApi,
  CatalogItem,
  CatalogType,
  Episode,
  TmdbResult,
} from "../api/catalog";

interface FormState {
  editingId: string | null;
  tmdbId: number;
  type: CatalogType;
  title: string;
  originalTitle: string;
  overview: string;
  posterUrl: string;
  backdropUrl: string;
  year: string;
  voteAverage: number;
  videoUrl: string;
  episodes: Episode[];
  published: boolean;
}

const emptyEpisode = (n: number): Episode => ({
  season: 1,
  episode: n,
  title: "",
  videoUrl: "",
});

// Painel do Cinema — SÓ admin. Busca metadados no TMDB e publica títulos
// (o vídeo é a URL que o admin hospeda; conteúdo licenciado, declarado pelo admin).
export function CinemaAdminPage() {
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TmdbResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadItems = async () => {
    try {
      setItems(await catalogApi.adminList());
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (user?.isAdmin) loadItems();
  }, [user]);

  if (!user?.isAdmin) {
    return (
      <PageContainer>
        <div className="py-20 text-center text-ink/50">
          Acesso restrito ao administrador.
        </div>
      </PageContainer>
    );
  }

  const search = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    try {
      setResults(await catalogApi.tmdb(query));
    } catch {
      setError("Erro na busca do TMDB (confira a TMDB_API_KEY).");
    } finally {
      setSearching(false);
    }
  };

  const openAdd = (r: TmdbResult) =>
    setForm({
      editingId: null,
      tmdbId: r.tmdbId,
      type: r.type,
      title: r.title,
      originalTitle: r.originalTitle,
      overview: r.overview,
      posterUrl: r.posterUrl,
      backdropUrl: r.backdropUrl,
      year: r.year,
      voteAverage: r.voteAverage,
      videoUrl: "",
      episodes: r.type === "series" ? [emptyEpisode(1)] : [],
      published: true,
    });

  const openEdit = (it: CatalogItem) =>
    setForm({
      editingId: it._id,
      tmdbId: it.tmdbId || 0,
      type: it.type,
      title: it.title,
      originalTitle: it.originalTitle || "",
      overview: it.overview,
      posterUrl: it.posterUrl,
      backdropUrl: it.backdropUrl,
      year: it.year,
      voteAverage: it.voteAverage,
      videoUrl: it.videoUrl || "",
      episodes: it.episodes && it.episodes.length ? it.episodes : [],
      published: it.published !== false,
    });

  const save = async () => {
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        tmdbId: form.tmdbId,
        type: form.type,
        title: form.title,
        originalTitle: form.originalTitle,
        overview: form.overview,
        posterUrl: form.posterUrl,
        backdropUrl: form.backdropUrl,
        year: form.year,
        voteAverage: form.voteAverage,
        videoUrl: form.videoUrl,
        episodes: form.type === "series" ? form.episodes : [],
        published: form.published,
      };
      if (form.editingId) {
        await catalogApi.update(form.editingId, payload);
      } else {
        await catalogApi.create(payload);
      }
      setForm(null);
      setResults([]);
      setQuery("");
      await loadItems();
    } catch {
      setError("Erro ao salvar o título.");
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (it: CatalogItem) => {
    await catalogApi.update(it._id, { published: !it.published });
    await loadItems();
  };

  const remove = async (it: CatalogItem) => {
    if (!confirm(`Remover "${it.title}" do catálogo?`)) return;
    await catalogApi.remove(it._id);
    await loadItems();
  };

  // helpers do formulário de episódios (série)
  const setEp = (i: number, patch: Partial<Episode>) =>
    setForm((f) =>
      f
        ? {
            ...f,
            episodes: f.episodes.map((e, idx) =>
              idx === i ? { ...e, ...patch } : e
            ),
          }
        : f
    );
  const addEp = () =>
    setForm((f) =>
      f ? { ...f, episodes: [...f.episodes, emptyEpisode(f.episodes.length + 1)] } : f
    );
  const delEp = (i: number) =>
    setForm((f) =>
      f ? { ...f, episodes: f.episodes.filter((_, idx) => idx !== i) } : f
    );

  return (
    <PageContainer>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-ink">🎬 Cinema — Admin</h1>
        <Link to="/cinema" className="text-sm text-teal-600 hover:underline">
          Ver catálogo →
        </Link>
      </div>

      {error && (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}

      {/* busca TMDB */}
      <div className="mb-6 rounded-xl border border-ink/10 bg-white p-4">
        <p className="mb-2 text-sm font-semibold text-ink">Adicionar título</p>
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && search()}
            placeholder="Buscar filme ou série no TMDB…"
            className="flex-1 rounded-lg border border-ink/15 px-3 py-2 text-sm"
          />
          <button
            onClick={search}
            disabled={searching}
            className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600 disabled:opacity-60"
          >
            {searching ? "Buscando…" : "Buscar"}
          </button>
        </div>

        {results.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {results.map((r) => (
              <button
                key={`${r.type}-${r.tmdbId}`}
                onClick={() => openAdd(r)}
                className="flex gap-2 rounded-lg border border-ink/10 p-2 text-left transition hover:bg-sand"
              >
                {r.posterUrl ? (
                  <img
                    src={r.posterUrl}
                    alt=""
                    className="h-20 w-14 shrink-0 rounded object-cover"
                  />
                ) : (
                  <div className="h-20 w-14 shrink-0 rounded bg-ink/10" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">
                    {r.title}
                  </p>
                  <p className="text-[11px] text-ink/50">
                    {r.year} · {r.type === "series" ? "Série" : "Filme"}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* formulário (adicionar/editar) */}
      {form && (
        <div className="mb-6 rounded-xl border border-teal-200 bg-white p-4">
          <div className="flex items-start gap-3">
            {form.posterUrl && (
              <img
                src={form.posterUrl}
                alt=""
                className="h-28 w-20 shrink-0 rounded object-cover"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">
                {form.title}{" "}
                <span className="text-sm font-normal text-ink/50">
                  {form.year} · {form.type === "series" ? "Série" : "Filme"}
                </span>
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-ink/60">
                {form.overview}
              </p>
            </div>
          </div>

          {form.type === "movie" ? (
            <div className="mt-3">
              <label className="text-xs font-medium text-ink/70">
                URL do vídeo
              </label>
              <input
                value={form.videoUrl}
                onChange={(e) =>
                  setForm((f) => (f ? { ...f, videoUrl: e.target.value } : f))
                }
                placeholder="https://… (mp4/HLS onde você hospeda o filme)"
                className="mt-1 w-full rounded-lg border border-ink/15 px-3 py-2 text-sm"
              />
            </div>
          ) : (
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-ink/70">
                  Episódios
                </label>
                <button
                  onClick={addEp}
                  className="text-xs font-semibold text-teal-600 hover:underline"
                >
                  + episódio
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {form.episodes.map((ep, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-1">
                    <input
                      type="number"
                      value={ep.season}
                      onChange={(e) =>
                        setEp(i, { season: Number(e.target.value) })
                      }
                      className="w-14 rounded border border-ink/15 px-2 py-1 text-xs"
                      title="Temporada"
                    />
                    <input
                      type="number"
                      value={ep.episode}
                      onChange={(e) =>
                        setEp(i, { episode: Number(e.target.value) })
                      }
                      className="w-14 rounded border border-ink/15 px-2 py-1 text-xs"
                      title="Episódio"
                    />
                    <input
                      value={ep.title}
                      onChange={(e) => setEp(i, { title: e.target.value })}
                      placeholder="Título"
                      className="min-w-[120px] flex-1 rounded border border-ink/15 px-2 py-1 text-xs"
                    />
                    <input
                      value={ep.videoUrl}
                      onChange={(e) => setEp(i, { videoUrl: e.target.value })}
                      placeholder="URL do vídeo"
                      className="min-w-[160px] flex-[2] rounded border border-ink/15 px-2 py-1 text-xs"
                    />
                    <button
                      onClick={() => delEp(i)}
                      className="px-1 text-sm text-red-500"
                      title="Remover"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-ink/70">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(e) =>
                  setForm((f) => (f ? { ...f, published: e.target.checked } : f))
                }
              />
              Publicado (visível no catálogo)
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => setForm(null)}
                className="rounded-lg border border-ink/15 px-4 py-2 text-sm text-ink/70 hover:bg-sand"
              >
                Cancelar
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600 disabled:opacity-60"
              >
                {saving ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* catálogo atual */}
      <h2 className="mb-2 text-sm font-semibold text-ink/70">
        No catálogo ({items.length})
      </h2>
      <div className="flex flex-col gap-2">
        {items.map((it) => (
          <div
            key={it._id}
            className="flex items-center gap-3 rounded-lg border border-ink/10 bg-white p-2"
          >
            {it.posterUrl ? (
              <img
                src={it.posterUrl}
                alt=""
                className="h-16 w-11 shrink-0 rounded object-cover"
              />
            ) : (
              <div className="h-16 w-11 shrink-0 rounded bg-ink/10" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">
                {it.title}
              </p>
              <p className="text-xs text-ink/50">
                {it.year} · {it.type === "series" ? "Série" : "Filme"}
                {it.type === "series" &&
                  ` · ${it.episodes?.length || 0} ep.`}
                {!it.published && " · rascunho"}
              </p>
            </div>
            <button
              onClick={() => togglePublish(it)}
              className="rounded-lg border border-ink/15 px-2 py-1 text-xs text-ink/70 hover:bg-sand"
            >
              {it.published ? "Despublicar" : "Publicar"}
            </button>
            <button
              onClick={() => openEdit(it)}
              className="rounded-lg border border-ink/15 px-2 py-1 text-xs text-ink/70 hover:bg-sand"
            >
              Editar
            </button>
            <button
              onClick={() => remove(it)}
              className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
            >
              Excluir
            </button>
          </div>
        ))}
        {items.length === 0 && (
          <p className="py-6 text-center text-sm text-ink/40">
            Nenhum título ainda. Busque no TMDB acima para adicionar.
          </p>
        )}
      </div>
    </PageContainer>
  );
}
