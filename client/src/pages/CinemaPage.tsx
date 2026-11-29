import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageContainer } from "../components/NavBar";
import { useAuth } from "../context/AuthContext";
import {
  streamingApi,
  StreamingConfig,
  StreamingMe,
  StreamingSubscribeResult,
} from "../api/streaming";

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

// Cinema PÚBLICO: qualquer um vê o catálogo (filmes/séries) sem login. A conta
// só é exigida ao assinar. O catálogo é o Lumigo embutido via iframe/WebView.
export function CinemaPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [config, setConfig] = useState<StreamingConfig | null>(null);
  const [me, setMe] = useState<StreamingMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [subscribing, setSubscribing] = useState(false);
  const [pix, setPix] = useState<StreamingSubscribeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const cfg = await streamingApi.config();
      setConfig(cfg);
      if (user) {
        try {
          setMe(await streamingApi.me());
        } catch {
          setMe(null);
        }
      } else {
        setMe(null);
      }
    } catch {
      setError("Não foi possível carregar o Cinema.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // recarrega quando o usuário loga/desloga
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSubscribe = async () => {
    // sem conta → manda criar conta (volta para o Cinema depois)
    if (!user) {
      navigate("/register");
      return;
    }
    setSubscribing(true);
    setError(null);
    try {
      const res = await streamingApi.subscribe({ method: "pix" });
      if (res.status === "active" || res.status === "trialing") {
        setMe(await streamingApi.me()); // já liberou (dev/cartão)
      } else {
        setPix(res); // PIX pendente: mostra o código
      }
    } catch {
      setError("Não foi possível iniciar a assinatura.");
    } finally {
      setSubscribing(false);
    }
  };

  const handleConfirmPix = async () => {
    setSubscribing(true);
    try {
      await streamingApi.refresh();
      setMe(await streamingApi.me());
      setPix(null);
    } catch {
      setError("Pagamento ainda não confirmado. Tente de novo em instantes.");
    } finally {
      setSubscribing(false);
    }
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="py-20 text-center text-ink/50">Carregando…</div>
      </PageContainer>
    );
  }

  // aba desligada (sem catálogo configurado)
  if (config && !config.enabled) {
    return (
      <PageContainer>
        <div className="mx-auto max-w-md rounded-2xl border border-ink/10 bg-white p-8 text-center">
          <div className="mb-3 text-4xl">🎬</div>
          <h1 className="text-xl font-bold text-ink">Cinema em breve</h1>
          <p className="mt-2 text-sm text-ink/60">
            O catálogo de filmes e séries ainda está sendo preparado.
          </p>
        </div>
      </PageContainer>
    );
  }

  const isSubscriber = !!me?.entitled;

  return (
    <PageContainer>
      {/* barra de assinatura — some para quem já é assinante ativo */}
      {!isSubscriber && config && (
        <div className="mb-3 rounded-xl border border-ink/10 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-ink">🎬 Assine o Cinema</p>
              <p className="text-sm text-ink/60">
                Acesso completo a filmes e séries por {brl(config.priceCents)}
                /mês.
                {!user && " Crie sua conta para assinar."}
              </p>
            </div>
            {!pix && (
              <button
                onClick={handleSubscribe}
                disabled={subscribing}
                className="shrink-0 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-600 disabled:opacity-60"
              >
                {subscribing
                  ? "Processando…"
                  : user
                    ? "Assinar"
                    : "Criar conta e assinar"}
              </button>
            )}
          </div>

          {error && (
            <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
              {error}
            </p>
          )}

          {pix && (
            <div className="mt-3 border-t border-ink/10 pt-3">
              <p className="mb-2 text-sm font-medium text-ink/80">
                Pague o PIX para liberar:
              </p>
              {pix.pixQrImage && (
                <img
                  src={pix.pixQrImage}
                  alt="QR Code PIX"
                  className="mb-2 h-40 w-40 rounded-lg border border-ink/10"
                />
              )}
              {pix.pixCopiaECola && (
                <textarea
                  readOnly
                  value={pix.pixCopiaECola}
                  onClick={(e) => e.currentTarget.select()}
                  rows={3}
                  className="mb-2 w-full resize-none rounded-lg border border-ink/15 bg-sand p-2 text-xs"
                />
              )}
              <button
                onClick={handleConfirmPix}
                disabled={subscribing}
                className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-600 disabled:opacity-60"
              >
                {subscribing ? "Verificando…" : "Já paguei"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* catálogo (público) — todos veem, sem login */}
      {config?.lumigoUrl ? (
        <iframe
          src={config.lumigoUrl}
          title="Cinema"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          className="h-[calc(100vh-11rem)] w-full rounded-xl border border-ink/10 bg-black"
        />
      ) : (
        <div className="py-20 text-center text-ink/50">
          Catálogo indisponível.
        </div>
      )}
    </PageContainer>
  );
}
