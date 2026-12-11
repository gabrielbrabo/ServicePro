import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { usePwaInstall } from "../lib/pwa";

// Popup de instalação do app (PWA). Aparece ao entrar no sistema (inclusive ao
// recarregar) enquanto o app não estiver instalado. Depois que o usuário
// escolhe ("Instalar app" ou "Continuar na web"), NÃO reaparece nesta sessão —
// nem ao recarregar nem ao trocar de tela. Volta só numa NOVA sessão (quando
// fecha e abre o app de novo), pois a dispensa fica em sessionStorage.
const DISMISS_KEY = "sp_install_dismissed";

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}
function markDismissed() {
  try {
    sessionStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* sem sessionStorage: ignora */
  }
}

export function InstallPrompt() {
  const { canInstall, installed, install } = usePwaInstall();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (installed) return; // já instalado → nunca mostra
    if (wasDismissed()) return; // já dispensou nesta sessão → não repete
    if (location.pathname.startsWith("/app")) return; // já é a página de instalar
    const t = setTimeout(() => {
      if (!wasDismissed()) setOpen(true);
    }, 1200); // deixa a tela carregar
    return () => clearTimeout(t);
    // roda uma vez por carregamento da página; navegar entre telas não repete
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!open) return null;

  // dispensa pela sessão: fecha e não volta até fechar/abrir o app de novo
  const close = () => {
    markDismissed();
    setOpen(false);
  };

  const onInstall = async () => {
    markDismissed();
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
