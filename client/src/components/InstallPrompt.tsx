import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { usePwaInstall } from "../lib/pwa";

// Popup de instalação do app (PWA). Aparece TODA vez que o usuário entra no
// sistema enquanto o app não estiver instalado. Em Android/Chrome o botão
// instala direto; em iPhone/sem prompt nativo, manda para /app (passo a passo).
//
// Flag de módulo: evita abrir de novo ao navegar entre telas DENTRO da mesma
// visita. Ela zera a cada carregamento da página, então ao sair e entrar de
// novo o popup reaparece normalmente.
let shownThisLoad = false;

export function InstallPrompt() {
  const { canInstall, installed, install } = usePwaInstall();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (installed) return; // já instalado → nunca mostra
    if (shownThisLoad) return; // já mostrou nesta visita → não repete ao navegar
    if (location.pathname.startsWith("/app")) return; // já é a página de instalar
    const t = setTimeout(() => {
      setOpen(true);
      shownThisLoad = true;
    }, 1200); // deixa a tela carregar
    return () => clearTimeout(t);
  }, [installed, location.pathname]);

  if (!open) return null;

  // "Continuar na web": só fecha nesta visita. Ao sair e entrar de novo, volta.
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
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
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
