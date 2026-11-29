import { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { usePwaInstall } from "../lib/pwa";

// Popup de instalação do app (PWA). Aparece TODA vez que o usuário entra/volta
// ao sistema enquanto o app não estiver instalado — inclusive quando o celular
// ou navegador restaura a página da memória (bfcache), em que não há recarga.
// Nada fica salvo: não existe "dispensar para sempre". Clicar fora fecha.
export function InstallPrompt() {
  const { canInstall, installed, install } = usePwaInstall();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const onApp = location.pathname.startsWith("/app");
  // valor mais recente de "pode mostrar?" para os listeners usarem
  const canShow = useRef(true);
  canShow.current = !installed && !onApp;

  useEffect(() => {
    const show = () => {
      if (canShow.current) setOpen(true);
    };

    // 1) ao carregar a tela
    const t = setTimeout(show, 1200);

    // 2) ao voltar pro app: troca de aba, volta do segundo plano, botão voltar,
    //    restauração da página da memória (bfcache) etc.
    const onVisible = () => {
      if (document.visibilityState === "visible") show();
    };
    const onPageShow = () => show();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", show);

    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", show);
    };
  }, []);

  if (!open) return null;

  // Fecha agora (clicar fora ou "Continuar na web"). Ao sair e voltar, reaparece.
  const close = () => setOpen(false);

  const onInstall = async () => {
    if (canInstall) {
      setBusy(true);
      const r = await install();
      setBusy(false);
      setOpen(false);
      if (r === "unavailable") navigate("/app");
    } else {
      // iPhone / sem prompt nativo: leva ao passo a passo
      setOpen(false);
      navigate("/app");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      onClick={close}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <img
            src="/icon-192.png"
            alt="Ícone do ServiçosPro"
            className="h-12 w-12 shrink-0 rounded-2xl"
          />
          <div>
            <p className="font-bold text-ink">Instalar o ServiçosPro?</p>
            <p className="text-sm text-ink/60">
              Abre direto da tela inicial, mais rápido e sem digitar endereço.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            onClick={onInstall}
            disabled={busy}
            className="h-11 rounded-xl bg-teal-500 font-semibold text-white transition hover:bg-teal-600 disabled:opacity-60"
          >
            {busy ? "Instalando…" : "📲 Instalar app"}
          </button>
          <button
            onClick={close}
            className="h-11 rounded-xl border border-ink/15 font-medium text-ink/70 transition hover:bg-sand"
          >
            Continuar na web
          </button>
        </div>
      </div>
    </div>
  );
}
