import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { usePwaInstall } from "../lib/pwa";

// Popup de instalação do app (PWA). Aparece ao entrar no sistema se o app ainda
// não estiver instalado. Depois de aparecer (ou ser dispensado) entra em
// "soneca" por 7 dias — não reaparece a cada visita. Em Android/Chrome o botão
// instala direto; em iPhone/sem prompt nativo, manda para /app (passo a passo).
const SNOOZE_KEY = "sp_install_prompt_until";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias
const SNOOZE_LONG_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias (após decidir instalar)

function isSnoozed(): boolean {
  try {
    const v = localStorage.getItem(SNOOZE_KEY);
    return !!v && Date.now() < Number(v);
  } catch {
    return false;
  }
}

function snooze(ms: number = SNOOZE_MS) {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + ms));
  } catch {
    /* sem localStorage: ignora */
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
    if (isSnoozed()) return; // apareceu/dispensou há pouco → espera a soneca
    if (location.pathname.startsWith("/app")) return; // já é a página de instalar
    const t = setTimeout(() => {
      setOpen(true);
      snooze(); // só reaparece após 7 dias, não importa como o usuário fechar
    }, 1200); // deixa a tela carregar
    return () => clearTimeout(t);
  }, [installed, canInstall, location.pathname]);

  if (!open) return null;

  // "Continuar na web": só fecha. A soneca de 7 dias já foi marcada ao abrir.
  const close = () => setOpen(false);

  const onInstall = async () => {
    if (canInstall) {
      setBusy(true);
      const r = await install();
      setBusy(false);
      snooze(SNOOZE_LONG_MS); // decidiu instalar → não insiste por 30 dias
      setOpen(false);
      if (r === "unavailable") navigate("/app");
    } else {
      // iPhone / sem prompt nativo: leva ao passo a passo
      snooze(SNOOZE_LONG_MS);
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
