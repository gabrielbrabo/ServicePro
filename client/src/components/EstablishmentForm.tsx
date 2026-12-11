import { readRef, clearRef } from "../lib/ref";
import { useEffect, useState, FormEvent } from "react";
import { catalogApi, Category } from "../api/catalog";
import { establishmentApi, Establishment } from "../api/establishment";
import { AddressAutocomplete, ResolvedAddress } from "./AddressAutocomplete";
import {
  SEGMENT_LIST,
  SegmentKey,
  categorySegment,
  segmentEnabled,
  isUnifiedSegment,
  segmentLabel,
  ACTIVE_SEGMENT_LIST,
  SKIP_AREA_STEP,
  UNIFICAR_BELEZA_GERAL,
  UNIFIED_LABEL,
  UNIFIED_DESCRIPTION,
  SOLO_MONTHLY,
} from "../lib/segments";
import { subscriptionApi } from "../api/subscription";
import { CouponField } from "./CouponField";
import { CouponCheck } from "../api/coupon";
import { affiliateApi } from "../api/affiliate";
import { useAuth } from "../context/AuthContext";

// Cadastro em 3 etapas:
// 1) Área  ->  2) Dados do negócio  ->  3) Plano (ciclo + método + cobrança)
// Teste de oferta (lib/segments): com Saude desligada e Beleza+Gerais
// unificadas, sobra uma area so e a etapa 1 e pulada (SKIP_AREA_STEP).
// Ao final: cria o estabelecimento e a assinatura, e abre a página de pagamento.
export function EstablishmentForm({
  onCreated,
  onCancel,
}: {
  onCreated: (e: Establishment) => void;
  onCancel?: () => void;
}) {
  const { user } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [step, setStep] = useState<1 | 2 | 3>(SKIP_AREA_STEP ? 2 : 1);

  const [form, setForm] = useState({
    name: "",
    segment: "beleza" as SegmentKey,
    billingCycle: "mensal" as "mensal" | "anual",
    // plano SOLO (só o dono, sem funcionários) x equipe (até 5 inclusos)
    solo: false,
    category: "",
    description: "",
    phone: "",
    country: "Brasil",
    state: "",
    city: "",
    neighborhood: "",
    street: "",
    number: "",
  });

  // dados de cobrança (assinatura)
  const [method, setMethod] = useState<"pix" | "cartao">("pix");
  const [cpfCnpj, setCpfCnpj] = useState("");
  const [email, setEmail] = useState(user?.email || "");
  // dados do cartão (só quando method === "cartao")
  const [cardHolder, setCardHolder] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCcv, setCardCcv] = useState("");
  const [cep, setCep] = useState("");
  const [addressNumber, setAddressNumber] = useState("");
  const [cardPhone, setCardPhone] = useState(user?.phone || "");

  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(
    null
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // link/código de quem indicou (afiliado/representante). Pré-preenche a partir
  // do ?ref guardado no link do afiliado; o dono também pode colar manualmente.
  const [referredBy, setReferredBy] = useState("");
  // escolha OBRIGATORIA: "yes" = fui indicado (link obrigatorio) | "no" = nao
  // fui indicado. null = ainda nao escolheu (nao deixa concluir o cadastro).
  const [referralChoice, setReferralChoice] = useState<"yes" | "no" | null>(
    null
  );
  // veio pelo link do afiliado: ja marca "Sim", preenche e confirma no back o
  // nome de quem indicou (mostrado em destaque para o indicado nao trocar)
  const [linkedRef, setLinkedRef] = useState<{ name: string } | null>(null);
  const [editRef, setEditRef] = useState(false);
  useEffect(() => {
    // so vale se veio pelo link ha pouco tempo (lib/ref: validade de 30 dias)
    const saved = readRef() || "";
    if (!saved) return;
    setReferredBy(saved);
    setReferralChoice("yes");
    affiliateApi
      .checkRef(saved)
      .then((r) => {
        if (r.valid && r.affiliateName) setLinkedRef({ name: r.affiliateName });
      })
      .catch(() => {
        // link invalido/proprio link: deixa o campo aberto para corrigir
      });
  }, []);
  // o dono logado JA foi indicado por um afiliado? Se sim, travamos o campo e
  // mostramos por quem foi indicado (nao da pra trocar de afiliado depois).
  const [referrer, setReferrer] = useState<{
    referred: boolean;
    affiliateName?: string;
  } | null>(null);
  useEffect(() => {
    affiliateApi
      .myReferrer()
      .then((r) => {
        setReferrer(r);
        // conta ja vinculada a um afiliado: o ?ref guardado nao serve mais
        if (r.referred) clearRef();
      })
      .catch(() => setReferrer({ referred: false }));
  }, []);
  // cupom (meses grátis = sem pagamento agora; desconto = preço menor)
  const [coupon, setCoupon] = useState<CouponCheck | null>(null);
  const isFree = coupon?.type === "free";
  // negócio já criado (para retentar o pagamento sem duplicar o cadastro)
  const [createdEst, setCreatedEst] = useState<Establishment | null>(null);
  // PIX gerado após assinar (mostrado na hora, antes de entrar no painel)
  const [pixAfter, setPixAfter] = useState<{
    image: string | null;
    code: string | null;
    url: string | null;
  } | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);

  const inputClass =
    "h-12 w-full rounded-xl border border-ink/15 bg-white px-4 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20";

  const catInArea = (c: Category, seg: string) => {
    const s = categorySegment(c);
    if (!segmentEnabled(s)) return false; // area desligada (teste de oferta)
    // Beleza + Gerais unificadas: as categorias das duas aparecem juntas
    if (isUnifiedSegment(seg)) return !s || isUnifiedSegment(s);
    return !s || s === seg;
  };

  // area REAL gravada no estabelecimento/assinatura: com Beleza+Gerais
  // unificadas, vem da categoria escolhida (libera os modulos certos)
  const effectiveSegment = (): SegmentKey => {
    if (!isUnifiedSegment(form.segment)) return form.segment;
    const cat = categories.find((c) => c._id === form.category);
    const s = cat ? categorySegment(cat) : undefined;
    return s && isUnifiedSegment(s) ? s : form.segment;
  };

  // cartoes da etapa "Área": Beleza+Gerais viram um cartao so quando unificadas
  const areaOptions = UNIFICAR_BELEZA_GERAL
    ? ACTIVE_SEGMENT_LIST.filter((s) => s.key !== "geral").map((s) =>
        isUnifiedSegment(s.key)
          ? { ...s, label: UNIFIED_LABEL, description: UNIFIED_DESCRIPTION }
          : s
      )
    : ACTIVE_SEGMENT_LIST;
  const pickCategory = (list: Category[], seg: string) => {
    const match = list.find((c) => catInArea(c, seg));
    return (match || list[0])?._id || "";
  };

  useEffect(() => {
    catalogApi.categories().then((c) => {
      setCategories(c);
      setForm((f) => ({ ...f, category: pickCategory(c, f.segment) }));
    });
  }, []);

  const visibleCategories = categories.filter((c) =>
    catInArea(c, form.segment)
  );

  const update =
    (field: keyof typeof form) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >
    ) => {
      setForm({ ...form, [field]: e.target.value });
    };

  const applyResolved = (addr: ResolvedAddress) => {
    setForm((f) => ({
      ...f,
      country: addr.country || "Brasil",
      state: addr.state,
      city: addr.city,
      neighborhood: addr.neighborhood,
      street: addr.street,
      number: addr.number || f.number,
    }));
    setCoords({ lat: addr.lat, lon: addr.lon });
    setError("");
  };

  // preço conforme a área e o ciclo. No plano solo, preço único (menor).
  const teamPrice =
    SEGMENT_LIST.find((s) => s.key === form.segment)?.priceMonthly ?? 0;
  const planPrice = form.solo ? SOLO_MONTHLY : teamPrice;
  const annualPrice = planPrice * 10;
  const annualMonthly = annualPrice / 12;
  // economia do anual: 12 meses cheios - o que paga no anual (2 meses gratis)
  const annualFull = planPrice * 12;
  const annualSaved = annualFull - annualPrice;
  const annualPercent =
    annualFull > 0 ? Math.round((annualSaved / annualFull) * 100) : 0;
  const money = (n: number) =>
    n.toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  // MM/AA -> { month, year(YYYY) } | null
  const parseExpiry = (s: string) => {
    const m = s.trim().match(/^(\d{2})\s*\/\s*(\d{2,4})$/);
    if (!m) return null;
    return { month: m[1], year: m[2].length === 2 ? "20" + m[2] : m[2] };
  };

  // valida os dados de cobranca (etapa Plano). "" = ok
  const billingError = (): string => {
    // cupom de meses grátis: não pede dados de pagamento agora
    if (isFree) return "";
    if (!cpfCnpj.trim())
      return "Informe o CPF ou CNPJ do responsável pela cobrança.";
    if (!/^\S+@\S+\.\S+$/.test(email.trim()))
      return "Informe um e-mail válido para a cobrança.";
    if (method === "cartao") {
      if (
        !cardHolder.trim() ||
        cardNumber.replace(/\s/g, "").length < 12 ||
        !parseExpiry(cardExpiry) ||
        cardCcv.trim().length < 3
      )
        return "Preencha os dados do cartão (validade no formato MM/AA).";
      if (!cep.trim() || !addressNumber.trim() || !cardPhone.trim())
        return "Preencha CEP, número do endereço e telefone do titular.";
    }
    return "";
  };

  // valida os dados do negocio (etapa Dados). "" = ok
  const dataError = (): string => {
    if (!form.name || !form.category)
      return "Informe o nome e a categoria do negócio";
    if (
      !form.country ||
      !form.state ||
      !form.city ||
      !form.neighborhood ||
      !form.street ||
      !form.number
    )
      return "Preencha o endereço completo (use a busca para facilitar)";
    if (!createdEst && !referrer?.referred) {
      if (!referralChoice)
        return "Informe se você foi indicado por um afiliado/representante";
      if (referralChoice === "yes" && !referredBy.trim())
        return "Cole o link do afiliado/representante que indicou você";
    }
    return "";
  };

  // Dados -> Plano
  const goToPlan = () => {
    const msg = dataError();
    setError(msg);
    if (msg) return;
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // Enter na etapa Dados so avanca para o Plano (nao cria nada ainda)
    if (step !== 3) {
      if (step === 2) goToPlan();
      return;
    }
    setError("");

    const dMsg = dataError();
    if (dMsg) {
      setError(dMsg);
      setStep(2);
      return;
    }
    const bMsg = billingError();
    if (bMsg) {
      setError(bMsg);
      return;
    }

    // indicação: escolha obrigatória (a menos que a conta já esteja vinculada)
    let refToSend: string | undefined;
    if (!createdEst && !referrer?.referred) {
      if (!referralChoice) {
        setError(
          "Informe se você foi indicado por um afiliado/representante"
        );
        return;
      }
      if (referralChoice === "yes") {
        if (!referredBy.trim()) {
          setError("Cole o link do afiliado/representante que indicou você");
          return;
        }
        // confere o link antes de cadastrar (link errado = sem comissão)
        try {
          await affiliateApi.checkRef(referredBy.trim());
          refToSend = referredBy.trim();
        } catch (err) {
          const msg = (err as { response?: { data?: { message?: string } } })
            ?.response?.data?.message;
          setError(msg || "Link de afiliado inválido. Confira o link.");
          return;
        }
      }
    }

    setSaving(true);
    setError("");
    try {
      // reaproveita o negócio já criado numa tentativa anterior (evita duplicar
      // o estabelecimento se o pagamento falhar e o usuário tentar de novo)
      let est = createdEst;
      if (!est) {
        est = await establishmentApi.create({
          name: form.name,
          segment: effectiveSegment(),
          billingCycle: form.billingCycle,
          category: form.category,
          description: form.description || undefined,
          phone: form.phone || undefined,
          address: {
            country: form.country,
            state: form.state,
            city: form.city,
            neighborhood: form.neighborhood,
            street: form.street,
            number: form.number,
          },
          location: coords
            ? { type: "Point", coordinates: [coords.lon, coords.lat] }
            : undefined,
          // indicação: link/código do afiliado/representante que indicou
          ref: refToSend,
        });
        setCreatedEst(est);
        // negocio criado: a indicacao ja foi enviada/consumida
        clearRef();
      }

      // cupom de meses grátis: ativa o período grátis (sem pagamento) e entra
      if (isFree && coupon) {
        await subscriptionApi.redeemCoupon(est._id, coupon.code);
        onCreated(est);
        return;
      }

      // cria a assinatura (o plano é a área). Se falhar, o erro APARECE.
      const exp = parseExpiry(cardExpiry);
      const res = await subscriptionApi.subscribe(est._id, {
        planId: effectiveSegment(),
        billingCycle: form.billingCycle,
        solo: form.solo,
        method,
        // cupom de desconto (o de meses grátis já foi tratado acima)
        couponCode: coupon?.type === "discount" ? coupon.code : undefined,
        cpfCnpj: cpfCnpj.trim(),
        email: email.trim(),
        card:
          method === "cartao" && exp
            ? {
                holderName: cardHolder.trim(),
                number: cardNumber.replace(/\s/g, ""),
                expiryMonth: exp.month,
                expiryYear: exp.year,
                ccv: cardCcv.trim(),
              }
            : undefined,
        holderInfo:
          method === "cartao"
            ? {
                postalCode: cep.replace(/\D/g, ""),
                addressNumber: addressNumber.trim(),
                phone: cardPhone.replace(/\D/g, ""),
              }
            : undefined,
      });

      // PIX: mostra o QR/copia-e-cola AQUI mesmo, na hora. Cartão: já cobrado,
      // entra direto no painel.
      if (
        method === "pix" &&
        (res.pixQrImage || res.pixCopiaECola || res.checkoutUrl)
      ) {
        setPixAfter({
          image: res.pixQrImage || null,
          code: res.pixCopiaECola || null,
          url: res.checkoutUrl || null,
        });
        return;
      }
      onCreated(est);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message;
      setError(
        createdEst
          ? `Pagamento não concluído: ${msg || "tente novamente"}`
          : msg || "Não foi possível concluir o cadastro. Tente novamente."
      );
    } finally {
      setSaving(false);
    }
  };

  // PIX pendente: verifica sozinho e entra no painel quando o pagamento cair
  // (sem depender do clique). Cartão nem chega aqui — já entra direto.
  useEffect(() => {
    if (!pixAfter || !createdEst) return;
    let n = 0;
    const id = setInterval(async () => {
      n += 1;
      try {
        const s = await subscriptionApi.refresh(createdEst._id);
        if (s.status === "active" || s.status === "trialing") {
          clearInterval(id);
          onCreated(createdEst);
        }
      } catch {
        /* ignora e tenta de novo */
      }
      if (n >= 75) clearInterval(id); // para depois de ~5min
    }, 4000);
    return () => clearInterval(id);
  }, [pixAfter, createdEst, onCreated]);

  // indicador de etapas
  const StepDots = () => (
    <div className="mb-5 flex items-center gap-2 text-xs font-medium">
      {(SKIP_AREA_STEP
        ? [
            [2, "Dados"],
            [3, "Plano"],
          ]
        : [
            [1, "Área"],
            [2, "Dados"],
            [3, "Plano"],
          ]
      ).map(([n, label], i, arr) => (
        <div key={n as number} className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full ${
              step >= (n as number)
                ? "bg-teal-500 text-white"
                : "bg-ink/10 text-ink/50"
            }`}
          >
            {i + 1}
          </span>
          <span className={step === (n as number) ? "text-ink" : "text-ink/40"}>
            {label}
          </span>
          {i < arr.length - 1 && <span className="text-ink/20">›</span>}
        </div>
      ))}
    </div>
  );

  // Tela do PIX após assinar: mostra o QR e o copia-e-cola na hora.
  if (pixAfter) {
    return (
      <div className="space-y-4 text-center">
        <div>
          <h3 className="font-display text-lg font-bold text-ink">
            Pague a assinatura com PIX
          </h3>
          <p className="mt-1 text-sm text-ink/60">
            Assim que o pagamento cair, sua assinatura é liberada
            automaticamente.
          </p>
        </div>

        {pixAfter.image && (
          <img
            src={pixAfter.image}
            alt="QR Code PIX"
            className="mx-auto h-60 w-60 rounded-lg border border-ink/10 bg-white p-2"
          />
        )}

        {pixAfter.code && (
          <div className="space-y-2">
            <p className="break-all rounded-lg bg-sand/60 px-3 py-2 text-left text-xs text-ink/70">
              {pixAfter.code}
            </p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard
                  ?.writeText(pixAfter.code as string)
                  .then(() => {
                    setCopiedPix(true);
                    setTimeout(() => setCopiedPix(false), 2000);
                  })
                  .catch(() => {});
              }}
              className="w-full rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-600"
            >
              {copiedPix ? "Código copiado!" : "Copiar código PIX"}
            </button>
          </div>
        )}

        {!pixAfter.image && !pixAfter.code && pixAfter.url && (
          <a
            href={pixAfter.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-600"
          >
            Abrir a cobrança
          </a>
        )}

        <div className="flex items-center justify-center gap-2 text-sm font-medium text-amber-600">
          <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
          Aguardando a confirmação do pagamento…
        </div>

        <button
          type="button"
          onClick={() => createdEst && onCreated(createdEst)}
          className="w-full rounded-lg border border-ink/15 px-5 py-2.5 text-sm font-medium text-ink/70 transition hover:bg-sand"
        >
          Ir para o painel
        </button>
        <p className="text-xs text-ink/40">
          Assim que o pagamento cair, entra no painel automaticamente.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <StepDots />

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* ETAPA 1 — ÁREA */}
      {step === 1 && (
        <>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink/70">
              Área do negócio
            </span>
            <div className="grid gap-3 sm:grid-cols-3">
              {areaOptions.map((s) => {
                const active = isUnifiedSegment(s.key)
                  ? isUnifiedSegment(form.segment)
                  : form.segment === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        segment: s.key,
                        category: pickCategory(categories, s.key),
                      }))
                    }
                    className={`rounded-xl border p-4 text-left transition ${
                      active
                        ? "border-teal-500 ring-2 ring-teal-500/20"
                        : "border-ink/15 hover:border-teal-500"
                    }`}
                  >
                    <p className="font-semibold text-ink">{s.label}</p>
                    <p className="mt-0.5 text-xs text-ink/50">{s.description}</p>
                    <p className="mt-2 text-sm font-semibold text-teal-600">
                      R$ {money(s.priceMonthly)}/mês
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex h-12 items-center justify-center rounded-xl bg-teal-500 px-6 font-semibold text-white transition hover:bg-teal-600"
            >
              Continuar
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-12 items-center justify-center rounded-xl border border-ink/15 px-6 font-medium text-ink/70 transition hover:bg-sand"
              >
                Cancelar
              </button>
            )}
          </div>
        </>
      )}

      {/* ETAPA 3 — PLANO + MÉTODO + DADOS DE COBRANÇA */}
      {step === 3 && (
        <>
          {/* tipo de plano: Solo (só o dono) x Equipe (até 5 inclusos) */}
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink/70">
              Tipo de plano
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, solo: true }))}
                className={`rounded-xl border p-4 text-left transition ${
                  form.solo
                    ? "border-teal-500 ring-2 ring-teal-500/20"
                    : "border-ink/15 hover:border-teal-500"
                }`}
              >
                <p className="font-semibold text-ink">Solo</p>
                <p className="mt-2 text-sm font-semibold text-teal-600">
                  R$ {money(SOLO_MONTHLY)}/mês
                </p>
                <p className="mt-0.5 text-xs text-ink/50">
                  Só você, sem funcionários
                </p>
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, solo: false }))}
                className={`rounded-xl border p-4 text-left transition ${
                  !form.solo
                    ? "border-teal-500 ring-2 ring-teal-500/20"
                    : "border-ink/15 hover:border-teal-500"
                }`}
              >
                <p className="font-semibold text-ink">Equipe</p>
                <p className="mt-2 text-sm font-semibold text-teal-600">
                  R$ {money(teamPrice)}/mês
                </p>
                <p className="mt-0.5 text-xs text-ink/50">
                  Até 5 funcionários inclusos
                </p>
              </button>
            </div>
            {form.solo && (
              <p className="mt-2 text-xs text-ink/50">
                Depois dá pra adicionar funcionários: é só fazer o upgrade
                pagando a diferença.
              </p>
            )}
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink/70">
              Plano ({segmentLabel(form.segment)})
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({ ...f, billingCycle: "mensal" }))
                }
                className={`rounded-xl border p-4 text-left transition ${
                  form.billingCycle === "mensal"
                    ? "border-teal-500 ring-2 ring-teal-500/20"
                    : "border-ink/15 hover:border-teal-500"
                }`}
              >
                <p className="font-semibold text-ink">Mensal</p>
                <p className="mt-2 text-sm font-semibold text-teal-600">
                  R$ {money(planPrice)}/mês
                </p>
                <p className="mt-0.5 text-xs text-ink/50">Cobrança todo mês</p>
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, billingCycle: "anual" }))}
                className={`relative rounded-xl border p-4 text-left transition ${
                  form.billingCycle === "anual"
                    ? "border-teal-500 ring-2 ring-teal-500/20"
                    : "border-ink/15 hover:border-teal-500"
                }`}
              >
                <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-ink">
                  -{annualPercent}%
                </span>
                <p className="font-semibold text-ink">
                  Anual{" "}
                  <span className="text-xs font-medium text-teal-600">
                    · mais vantajoso
                  </span>
                </p>
                <p className="mt-2 text-xs text-ink/40 line-through">
                  R$ {money(annualFull)}/ano
                </p>
                <p className="text-sm font-semibold text-teal-600">
                  R$ {money(annualPrice)}/ano
                </p>
                <p className="mt-0.5 text-xs text-ink/50">
                  equivale a R$ {money(annualMonthly)}/mês
                </p>
                <p className="mt-2 rounded-lg bg-teal-500/10 px-2 py-1 text-xs font-semibold text-teal-700">
                  Economize R$ {money(annualSaved)} por ano
                </p>
              </button>
            </div>

            {/* incentivo: quem esta no mensal ve quanto deixa de economizar */}
            {form.billingCycle === "mensal" && planPrice > 0 && (
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, billingCycle: "anual" }))}
                className="mt-3 block w-full rounded-xl border border-dashed border-teal-500/40 bg-teal-500/5 px-4 py-3 text-left text-sm transition hover:bg-teal-500/10"
              >
                <span className="font-semibold text-teal-700">
                  💡 No anual você economiza R$ {money(annualSaved)} por ano
                </span>
                <span className="mt-0.5 block text-ink/60">
                  Sai por R$ {money(annualMonthly)}/mês em vez de R${" "}
                  {money(planPrice)}/mês — 2 meses grátis.{" "}
                  <span className="font-semibold text-teal-600 underline">
                    Mudar para anual
                  </span>
                </span>
              </button>
            )}

            {form.billingCycle === "anual" && planPrice > 0 && (
              <ul className="mt-3 space-y-1.5 text-sm text-ink/70">
                <li className="flex items-start gap-2">
                  <span className="text-teal-600">✓</span>
                  <span>
                    <b>2 meses grátis</b>: paga 10 e usa 12 meses
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-teal-600">✓</span>
                  <span>
                    <b>{annualPercent}% de desconto</b> — R$ {money(annualSaved)}{" "}
                    a menos no ano
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-teal-600">✓</span>
                  <span>Uma cobrança só por ano — sem se preocupar todo mês</span>
                </li>
              </ul>
            )}
          </div>

          {/* cupom: meses grátis dispensam o pagamento agora */}
          <CouponField
            planId={form.segment}
            billingCycle={form.billingCycle}
            value={coupon}
            onChange={setCoupon}
          />

          {isFree ? (
            <div className="rounded-xl bg-teal-500/10 px-4 py-3 text-sm text-teal-800 dark:text-teal-200">
              <b>Sem cartão e sem PIX agora.</b> Você usa o sistema grátis
              durante o período do cupom. No fim dele, é só assinar em{" "}
              <b>Minha assinatura</b> para continuar — seus dados ficam salvos.
            </div>
          ) : (
          <>
          {/* método */}
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink/70">
              Forma de pagamento
            </span>
            <div className="flex gap-2">
              {(["pix", "cartao"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`rounded-xl border px-5 py-2.5 text-sm font-medium transition ${
                    method === m
                      ? "border-teal-500 bg-teal-500 text-white"
                      : "border-ink/15 text-ink/70 hover:bg-sand"
                  }`}
                >
                  {m === "pix" ? "PIX" : "Cartão de crédito"}
                </button>
              ))}
            </div>
          </div>

          {/* dados do cartão (só no cartão) */}
          {method === "cartao" && (
            <div className="space-y-3 rounded-xl border border-ink/10 bg-sand/40 p-4">
              <p className="text-sm font-semibold text-ink/70">
                Dados do cartão
              </p>
              <input
                value={cardHolder}
                onChange={(e) => setCardHolder(e.target.value)}
                placeholder="Nome impresso no cartão"
                className={inputClass}
              />
              <input
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="Número do cartão"
                inputMode="numeric"
                className={inputClass}
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={cardExpiry}
                  onChange={(e) => setCardExpiry(e.target.value)}
                  placeholder="Validade MM/AA"
                  className={inputClass}
                />
                <input
                  value={cardCcv}
                  onChange={(e) => setCardCcv(e.target.value)}
                  placeholder="CVV"
                  inputMode="numeric"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                  placeholder="CEP do titular"
                  inputMode="numeric"
                  className={inputClass}
                />
                <input
                  value={addressNumber}
                  onChange={(e) => setAddressNumber(e.target.value)}
                  placeholder="Nº do endereço"
                  className={inputClass}
                />
              </div>
              <input
                value={cardPhone}
                onChange={(e) => setCardPhone(e.target.value)}
                placeholder="Telefone do titular"
                inputMode="numeric"
                className={inputClass}
              />
              <p className="text-[11px] text-ink/45">
                CEP, número e telefone são exigidos pela operadora do cartão
                (antifraude). O cartão fica salvo para a cobrança mensal.
              </p>
            </div>
          )}

          {/* dados de cobrança */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink/70">
                CPF ou CNPJ
              </span>
              <input
                value={cpfCnpj}
                onChange={(e) => setCpfCnpj(e.target.value)}
                placeholder="Somente números"
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink/70">
                E-mail para cobrança
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                className={inputClass}
              />
            </label>
          </div>

          </>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setError("");
                setStep(2);
              }}
              className="inline-flex h-12 items-center justify-center rounded-xl border border-ink/15 px-6 font-medium text-ink/70 transition hover:bg-sand"
            >
              Voltar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-12 items-center justify-center rounded-xl bg-teal-500 px-6 font-semibold text-white transition hover:bg-teal-600 disabled:opacity-60"
            >
              {saving
                ? "Processando..."
                : isFree
                ? "Criar e começar grátis"
                : createdEst
                ? "Tentar pagamento novamente"
                : "Criar e ir para o pagamento"}
            </button>
          </div>
        </>
      )}

      {/* ETAPA 2 — DADOS DO NEGÓCIO */}
      {step === 2 && (
        <>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink/70">
              Nome do negócio
            </span>
            <input
              value={form.name}
              onChange={update("name")}
              placeholder="Ex: Barbearia do João - Centro"
              className={inputClass}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink/70">
                Categoria
              </span>
              <select
                value={form.category}
                onChange={update("category")}
                className={inputClass}
              >
                {visibleCategories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.icon ? `${c.icon} ` : ""}
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink/70">
                Telefone
              </span>
              <input
                value={form.phone}
                onChange={update("phone")}
                placeholder="(38) 99999-0000"
                className={inputClass}
              />
            </label>
          </div>

          <div className="rounded-xl border border-ink/10 bg-sand/50 p-4">
            <p className="mb-3 text-sm font-semibold text-ink/70">Endereço</p>
            <AddressAutocomplete onResolved={applyResolved} />
            {coords && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-teal-600">
                <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M16.7 5.3a1 1 0 010 1.4l-8 8a1 1 0 01-1.4 0l-4-4a1 1 0 011.4-1.4L8 12.6l7.3-7.3a1 1 0 011.4 0z"
                    clipRule="evenodd"
                  />
                </svg>
                Localização confirmada no mapa
              </p>
            )}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink/70">
                  Rua
                </span>
                <input
                  value={form.street}
                  onChange={update("street")}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink/70">
                  Número
                </span>
                <input
                  value={form.number}
                  onChange={update("number")}
                  placeholder="Ex: 1373"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink/70">
                  Bairro
                </span>
                <input
                  value={form.neighborhood}
                  onChange={update("neighborhood")}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink/70">
                  Cidade
                </span>
                <input
                  value={form.city}
                  onChange={update("city")}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink/70">
                  Estado (UF)
                </span>
                <input
                  value={form.state}
                  onChange={update("state")}
                  placeholder="Ex: MG"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink/70">
                  País
                </span>
                <input
                  value={form.country}
                  onChange={update("country")}
                  className={inputClass}
                  disabled
                />
              </label>
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink/70">
              Descrição
            </span>
            <textarea
              value={form.description}
              onChange={update("description")}
              rows={2}
              className="w-full rounded-xl border border-ink/15 bg-white px-4 py-3 outline-none focus:border-teal-500"
            />
          </label>

          {/* indicação: link/código de quem indicou (afiliado/representante).
              Se o dono JA foi indicado, o campo fica travado e mostra por quem. */}
          {referrer?.referred ? (
            <div className="rounded-xl border border-teal-500/30 bg-teal-500/5 px-4 py-3">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Indicação
              </span>
              <p className="text-sm text-ink">
                Indicado pelo afiliado/representante{" "}
                <strong>{referrer.affiliateName}</strong>
              </p>
              <span className="mt-1 block text-xs text-ink/40">
                Sua conta já está vinculada a este afiliado/representante — ele
                recebe a comissão das suas assinaturas.
              </span>
            </div>
          ) : linkedRef && !editRef && referralChoice === "yes" ? (
            // chegou pelo link do afiliado: ja marcado e preenchido
            <div className="rounded-xl border border-teal-500/30 bg-teal-500/5 px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="mb-1 block text-sm font-medium text-ink/70">
                    Indicação
                  </span>
                  <p className="text-sm text-ink">
                    ✓ Você foi indicado por{" "}
                    <strong>{linkedRef.name}</strong>
                  </p>
                  <span className="mt-1 block text-xs text-ink/45">
                    Preenchido automaticamente pelo link de indicação.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditRef(true)}
                  className="shrink-0 text-xs font-medium text-ink/40 hover:text-ink/70 hover:underline"
                >
                  Alterar
                </button>
              </div>
            </div>
          ) : (
            <fieldset className="rounded-xl border border-ink/10 p-4">
              <legend className="px-1 text-sm font-medium text-ink/70">
                Indicação <span className="text-red-500">*</span>
              </legend>
              <p className="text-xs text-ink/50">
                Você chegou ao ServiçosPro pela indicação de um
                afiliado/representante?
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm transition ${
                    referralChoice === "yes"
                      ? "border-teal-500 bg-teal-500/5 text-ink"
                      : "border-ink/15 text-ink/70 hover:border-teal-500"
                  }`}
                >
                  <input
                    type="radio"
                    name="referral"
                    checked={referralChoice === "yes"}
                    onChange={() => setReferralChoice("yes")}
                    className="h-4 w-4 text-teal-500 focus:ring-teal-500"
                  />
                  Sim, fui indicado
                </label>
                <label
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm transition ${
                    referralChoice === "no"
                      ? "border-teal-500 bg-teal-500/5 text-ink"
                      : "border-ink/15 text-ink/70 hover:border-teal-500"
                  }`}
                >
                  <input
                    type="radio"
                    name="referral"
                    checked={referralChoice === "no"}
                    onChange={() => setReferralChoice("no")}
                    className="h-4 w-4 text-teal-500 focus:ring-teal-500"
                  />
                  Não fui indicado
                </label>
              </div>

              {referralChoice === "yes" && (
                <label className="mt-3 block">
                  <span className="mb-1.5 block text-sm font-medium text-ink/70">
                    Link do afiliado/representante{" "}
                    <span className="text-red-500">*</span>
                  </span>
                  <input
                    value={referredBy}
                    onChange={(e) => setReferredBy(e.target.value)}
                    placeholder="Cole aqui o link de quem indicou você"
                    className={inputClass}
                  />
                  <span className="mt-1 block text-xs text-ink/40">
                    Se você chegou pelo link do afiliado, ele já vem preenchido.
                    Conferimos o link antes de concluir o cadastro.
                  </span>
                </label>
              )}
              {referralChoice === "no" && (
                <p className="mt-3 text-xs text-ink/50">
                  Sem problemas. Se alguém indicou você e lembrar depois, dá para
                  informar o link em <b>Minha assinatura</b>, no painel.
                </p>
              )}
            </fieldset>
          )}

          <div className="flex gap-3">
            {/* sem a etapa "Área" (teste de oferta), Voltar vira Cancelar */}
            {!SKIP_AREA_STEP ? (
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep(1);
                }}
                className="inline-flex h-12 items-center justify-center rounded-xl border border-ink/15 px-6 font-medium text-ink/70 transition hover:bg-sand"
              >
                Voltar
              </button>
            ) : (
              onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="inline-flex h-12 items-center justify-center rounded-xl border border-ink/15 px-6 font-medium text-ink/70 transition hover:bg-sand"
                >
                  Cancelar
                </button>
              )
            )}
            <button
              type="button"
              onClick={goToPlan}
              className="inline-flex h-12 items-center justify-center rounded-xl bg-teal-500 px-6 font-semibold text-white transition hover:bg-teal-600"
            >
              Continuar
            </button>
          </div>
        </>
      )}
    </form>
  );
}
