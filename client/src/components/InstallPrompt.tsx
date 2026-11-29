import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { usePwaInstall } from "../lib/pwa";

// Popup de instalação do app (PWA). Aparece ao entrar no sistema SE o app ainda
// não estiver instalado e o usuário não tiver dispensado antes. Pergunta:
// instalar ou continuar na web. Em Android/Chrome o botão instala direto; em
// iPhone/sem prompt nativo, manda para /app (passo a passo).
const DISMISS_KEY = "sp_install_prompt_dismissed";

export function InstallPrompt() {
  const { canInstall, installed, mobile, install } = usePwaInstall();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (installed) return; // já instalado → nunca mostra
    if (localStorage.getItem(DISMISS_KEY)) return; // já dispensou
    if (location.pathname.startsWith("/app")) return; // já é a página de instalar
    // aparece sempre que NÃO estiver instalado (não depende do prompt nativo ter
    // disparado — o botão Instalar usa o prompt se existir, senão vai pra /app)
    const t = setTimeout(() => setOpen(true), 1200); // deixa a tela carregar
    return () => clearTimeout(t);
  }, [installed, canInstall, mobile, location.pathname]);

  if (!open) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setOpen(false);
  };

  const onInstall = async () => {
    if (canInstall) {
      setBusy(true);
      const r = await install();
      setBusy(false);
      // aceito ou recusado no prompt nativo: fecha e não insiste de novo
      localStorage.setItem(DISMISS_KEY, "1");
      setOpen(false);
      if (r === "unavailable") navigate("/app");
    } else {
      // iPhone / sem prompt nativo: leva ao passo a passo
      localStorage.setItem(DISMISS_KEY, "1");
      setOpen(false);
      navigate("/app");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-4 sm:items-center"
      onClick={dismiss}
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
            onClick={dismiss}
            className="h-11 rounded-xl border border-ink/15 font-medium text-ink/70 transition hover:bg-sand"
          >
            Continuar na web
          </button>
        </div>
      </div>
    </div>
  );
}
