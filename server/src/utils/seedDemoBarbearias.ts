// @ts-nocheck
/**
 * SEED DE DEMONSTRAÇÃO — 5 barbearias de exemplo (Pirapora / Buritizeiro, MG).
 *
 * Para quê: mostrar a plataforma com conteúdo (estabelecimentos, agenda e
 * avaliações) ao apresentar o ServicePro para donos de salão. Os exemplos
 * aparecem na busca e funcionam como um estabelecimento real (serviços,
 * horário de funcionamento, nota e avaliações).
 *
 * MARCADOR: o nome de cada estabelecimento começa com "Exemplo - ", para que
 * um cliente real não agende numa barbearia que não existe e vá até um
 * endereço inventado. (O campo isDemo: true também fica gravado, para uso
 * interno/limpeza.)
 *
 * SEGURANÇA DO DADO: tudo fica ligado a um DONO DEMO
 * (demo.owner@exemplo.servicepro) e a CLIENTES @exemplo.servicepro. O modo
 * --clean apaga SOMENTE esses registros; nunca toca em dado real. Nenhum
 * schema do seu sistema é alterado por este script.
 *
 * USO (dentro da pasta /server):
 *   npx ts-node src/utils/seedDemoBarbearias.ts           # cria/recria os exemplos
 *   npx ts-node src/utils/seedDemoBarbearias.ts --clean   # remove todos os exemplos
 *
 * Rode antes, uma vez, o seed de categorias (precisa da categoria "Barbearia"):
 *   npm run seed
 */
import mongoose from "mongoose";
import { connectDB } from "../config/db";
import { Category } from "../models/Category";
import { User } from "../models/User";
import { Establishment } from "../models/Establishment";
import { Service } from "../models/Service";
import { Availability } from "../models/Availability";
import { Booking } from "../models/Booking";
import { Review } from "../models/Review";
import { Subscription } from "../models/Subscription";
import { getPlan, priceForCycle } from "../config/plans";

const DEMO_DOMAIN = "exemplo.servicepro";
const OWNER_EMAIL = `demo.owner@${DEMO_DOMAIN}`;
const DEMO_PASSWORD = "DemoServicePro#2026";

// slug simples p/ gerar e-mails demo a partir do nome do cliente
const slug = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// avatar realista (iniciais coloridas) sem usar foto de pessoa real
const avatarUrl = (name) =>
  `https://ui-avatars.com/api/?background=random&rounded=true&name=${encodeURIComponent(
    name
  )}`;

// Datas de avaliação ÚNICAS, de 01/10/2026 até hoje, em horário comercial.
// Cada chamada devolve um dia diferente (distribuídos no período), para que
// nenhuma avaliação tenha a mesma data de outra.
const REVIEW_START = new Date(2026, 9, 1); // 01/10/2026 (mês 9 = outubro)
let gReview = 0;
let gTotalReviews = 1;
function nextReviewDate() {
  const now = new Date();
  const DAY = 86400000;
  const spanDays = Math.max(
    gTotalReviews,
    Math.floor((now.getTime() - REVIEW_START.getTime()) / DAY)
  );
  const i = gReview++;
  const dayOffset = Math.floor((i * spanDays) / gTotalReviews); // dias distintos
  const d = new Date(REVIEW_START.getTime() + dayOffset * DAY);
  d.setHours(9 + (i % 9), (i * 17) % 60, 0, 0); // horário comercial variado
  if (d.getTime() > now.getTime()) d.setTime(now.getTime() - 3600000);
  return d;
}

// Imagens de capa/perfil das barbearias (as mesmas de antes, uma por loja).
// A foto de perfil usa a primeira imagem da capa (ver createShop).
const COVERS: Record<string, string[]> = {
  domcorte: ["https://images.unsplash.com/photo-1585747860715-2ba37e788b70?w=800&q=70"],
  barberking: ["https://images.unsplash.com/photo-1621605815971-fbc98d665033?w=800&q=70"],
  navalha: ["https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=800&q=70"],
  ze: ["https://images.unsplash.com/photo-1512690459411-b9245aed614b?w=800&q=70"],
  studio: ["https://images.unsplash.com/photo-1599351431202-1e0f0137899a?w=800&q=70"],
  cortefino: ["https://images.unsplash.com/photo-1605497788044-5a32c7078486?w=800&q=70"],
  barbanegra: ["https://images.unsplash.com/photo-1622286342621-4bd786c2447c?w=800&q=70"],
};

// definição das 5 barbearias de exemplo (preços distintos por estabelecimento)

const SHOPS = [
  {
    key: "domcorte",
    name: "Barbearia Dom Corte",
    desc: "No coração do centro de Pirapora, a Dom Corte une tradição e estilo: corte masculino, barba na navalha com toalha quente e acabamento impecável. Ambiente climatizado e atendimento no horário marcado.",
    phone: "(38) 98401-1020",
    barbers: ["Diego", "Rafael"],
    address: {
      country: "Brasil",
      state: "MG",
      city: "Pirapora",
      neighborhood: "Centro",
      street: "Avenida Quintino Vargas",
      number: "285",
    },
    coords: [-44.9436, -17.3448],
    services: [
      { title: "Corte masculino", desc: "Tesoura e máquina, com finalização", price: 55, dur: 40 },
      { title: "Barba completa", desc: "Toalha quente e navalha", price: 45, dur: 30 },
      { title: "Corte + Barba", desc: "Combo completo", price: 90, dur: 60 },
      { title: "Pezinho / acabamento", desc: "Acabamento entre cortes", price: 25, dur: 15 },
      { title: "Platinado / Luzes", desc: "Descoloração e matização", price: 150, dur: 90 },
    ],
    reviews: [
      { name: "João Pedro S.", stars: 5, text: "Melhor corte que já fiz na cidade. O Diego caprichou no desenho da barba, saí renovado." },
      { name: "Rafael Almeida", stars: 5, text: "Ambiente top, atende no horário marcado certinho pelo app. Nada de ficar esperando." },
      { name: "Lucas Moreira", stars: 5, text: "Profissional atencioso, entendeu exatamente o que eu queria. Recomendo demais." },
      { name: "Marcos Vinícius", stars: 4, text: "Corte muito bom, só achei o valor da barba um pouco acima. Mas o serviço compensa." },
      { name: "Thiago Rocha", stars: 5, text: "Agendei pelo celular em 1 minuto. Chegou meu horário e já fui atendido. Prático demais." },
      { name: "Gabriel Ferreira", stars: 5, text: "Platinado ficou perfeito, sem estragar o cabelo. Mão de profissional de verdade." },
      { name: "Anderson Lima", stars: 5, text: "Levei meu filho também, atenderam as crianças com paciência. Virou nosso ponto fixo." },
      { name: "Pedro Henrique", stars: 4, text: "Bom atendimento e corte caprichado. Estacionamento na rua complica no horário de pico." },
      { name: "Wellington Souza", stars: 5, text: "Barba feita com navalha, toalha quente, massagem. Serviço completo mesmo." },
      { name: "Diego Costa", stars: 5, text: "Fui por indicação e não me arrependi. Já marquei o próximo horário." },
      { name: "Bruno Araújo", stars: 5, text: "Preço justo e qualidade alta. Difícil achar isso junto. Recomendo pra geral." },
      { name: "Felipe Nunes", stars: 4, text: "Corte ótimo. Só demorou um pouquinho pra começar, mas valeu a espera." },
      { name: "Renan Dias", stars: 5, text: "Atendimento nota 10, cadeira confortável e papo bom. Saio sempre satisfeito." },
      { name: "Carlos Eduardo", stars: 5, text: "Melhor barbearia de Pirapora na minha opinião. Capricho em cada detalhe." },
      { name: "Vinícius Prado", stars: 5, text: "Resultado excelente. Voltarei com certeza pra testar o combo." },
    ],
  },
  {
    key: "barberking",
    name: "BarberKing",
    desc: "Barbearia moderna em Pirapora, referência em degradê e cortes atuais. Equipe jovem, som bom e aquela experiência completa de barbearia. Agende pelo celular e seja atendido na hora certa.",
    phone: "(38) 98402-3344",
    barbers: ["Matheus", "Igor"],
    address: {
      country: "Brasil",
      state: "MG",
      city: "Pirapora",
      neighborhood: "Nova Pirapora",
      street: "Avenida Herculano Cintra Mourão",
      number: "940",
    },
    coords: [-44.9389, -17.3521],
    services: [
      { title: "Corte masculino", desc: "Degradê e social", price: 50, dur: 40 },
      { title: "Barba", desc: "Modelagem e navalha", price: 40, dur: 30 },
      { title: "Corte + Barba", desc: "Combo", price: 80, dur: 60 },
      { title: "Sobrancelha", desc: "Design na navalha", price: 20, dur: 15 },
    ],
    reviews: [
      { name: "Matheus Oliveira", stars: 5, text: "Degradê impecável, exatamente como pedi. Equipe jovem e antenada nos estilos." },
      { name: "Guilherme Santos", stars: 5, text: "Lugar estiloso, som bom, atendimento rápido. Marquei pelo app e deu tudo certo." },
      { name: "Igor Lacerda", stars: 4, text: "Corte muito bom. Estava cheio no sábado, mas respeitaram meu horário agendado." },
      { name: "Leonardo Martins", stars: 5, text: "Barba e sobrancelha ficaram alinhadas. Profissional caprichoso, recomendo." },
      { name: "Fábio Ramos", stars: 4, text: "Bom custo-benefício. Ambiente agradável pra esperar quando precisa." },
      { name: "Alex Santana", stars: 5, text: "Já é minha barbearia fixa. Preço honesto e sempre sai bem feito." },
      { name: "DanielPereira", stars: 4, text: "Atendimento simpático e corte dentro do esperado. Voltarei." },
    ],
  },
  {
    key: "navalha",
    name: "Navalha de Ouro",
    desc: "Barbearia clássica no centro de Buritizeiro, do jeito que o homem gosta: navalha, toalha quente e barba terapia. Tradição de bairro com acabamento de primeira, sempre pontual e caprichoso.",
    phone: "(38) 98403-5566",
    barbers: ["Sérgio"],
    address: {
      country: "Brasil",
      state: "MG",
      city: "Buritizeiro",
      neighborhood: "Centro",
      street: "Rua Barnabé Martins",
      number: "128",
    },
    coords: [-44.9625, -17.3498],
    services: [
      { title: "Corte clássico", desc: "Tesoura, estilo tradicional", price: 50, dur: 40 },
      { title: "Barba terapia", desc: "Toalha quente, óleos e navalha", price: 50, dur: 40 },
      { title: "Corte + Barba", desc: "Experiência completa", price: 95, dur: 60 },
      { title: "Pezinho", desc: "Acabamento", price: 20, dur: 15 },
    ],
    reviews: [
      { name: "Ricardo Fonseca", stars: 5, text: "Barba terapia é outro nível. Saí relaxado e com a barba perfeita." },
      { name: "Sérgio Andrade", stars: 5, text: "Corte clássico bem executado, do jeito antigo que é difícil achar hoje." },
      { name: "Paulo César", stars: 5, text: "Atendimento familiar, te tratam bem. Marquei pelo ServicePro sem complicação." },
      { name: "Júnior Macedo", stars: 5, text: "Único lugar que confio a barba. Mão firme e caprichosa. Recomendo." },
      { name: "Edson Lopes", stars: 5, text: "Ambiente limpo, profissional pontual e resultado impecável. Virei cliente fiel." },
    ],
  },
  {
    key: "ze",
    name: "Barbearia do Zé",
    desc: "A barbearia de confiança do bairro, em Buritizeiro. Corte bem feito, preço justo e papo bom. O Zé atende de segunda a sábado, agora com agendamento online pra você não pegar fila.",
    phone: "(38) 98404-7788",
    barbers: ["José"],
    address: {
      country: "Brasil",
      state: "MG",
      city: "Buritizeiro",
      neighborhood: "São Francisco",
      street: "Avenida Rio Branco",
      number: "412",
    },
    coords: [-44.9667, -17.354],
    services: [
      { title: "Corte masculino", desc: "Simples e bem feito", price: 45, dur: 40 },
      { title: "Barba", desc: "Aparar e modelar", price: 35, dur: 30 },
      { title: "Corte + Barba", desc: "Combo", price: 75, dur: 60 },
    ],
    reviews: [
      { name: "Antônio Carlos", stars: 5, text: "Barbeiro da antiga, preço de bairro e corte bem feito. Gente boa demais o Zé." },
      { name: "Marcelo Silva", stars: 4, text: "Atendimento honesto e rápido. Agora dá pra marcar pelo app, facilitou." },
    ],
  },
  {
    key: "studio",
    name: "Studio Barba & Cia",
    desc: "Novo point de barbearia em Pirapora, no Cidade Jardim. Corte social, degradê, barba e design de sobrancelha num ambiente aconchegante. Venha conhecer e marque seu horário.",
    phone: "(38) 98405-9900",
    barbers: ["André"],
    address: {
      country: "Brasil",
      state: "MG",
      city: "Pirapora",
      neighborhood: "Cidade Jardim",
      street: "Rua Leila Pereira Ramos",
      number: "760",
    },
    coords: [-44.9402, -17.348],
    services: [
      { title: "Corte masculino", desc: "Degradê e social", price: 48, dur: 40 },
      { title: "Barba", desc: "Navalha e finalização", price: 40, dur: 30 },
      { title: "Corte + Barba", desc: "Combo", price: 82, dur: 60 },
      { title: "Sobrancelha", desc: "Design", price: 18, dur: 15 },
    ],
    reviews: [], // novo na plataforma: sem avaliações
  },
  {
    key: "cortefino",
    name: "Corte Fino",
    desc: "Barbearia em Pirapora focada em corte social e degradê com acabamento milimétrico. Ambiente limpo, equipe treinada e horário garantido pelo app.",
    phone: "(38) 98406-1122",
    barbers: ["Fernando", "Rodrigo"],
    address: {
      country: "Brasil",
      state: "MG",
      city: "Pirapora",
      neighborhood: "Santos Dumont",
      street: "Rua Camilo dos Santos",
      number: "1443",
    },
    coords: [-44.946, -17.351],
    services: [
      { title: "Corte masculino", desc: "Social e degradê, acabamento fino", price: 52, dur: 40 },
      { title: "Barba", desc: "Modelagem e navalha", price: 42, dur: 30 },
      { title: "Corte + Barba", desc: "Combo completo", price: 88, dur: 60 },
      { title: "Pezinho", desc: "Acabamento", price: 22, dur: 15 },
      { title: "Sobrancelha", desc: "Design", price: 20, dur: 15 },
    ],
    reviews: [
      { name: "Rodrigo Teixeira", stars: 5, text: "Corte fino mesmo, atendimento impecável. Virei cliente fixo." },
      { name: "Henrique Alves", stars: 5, text: "Profissionais caprichosos, ambiente limpo e organizado." },
      { name: "Caio Barbosa", stars: 4, text: "Bom corte, só esperei um pouco além do horário marcado." },
      { name: "Otávio Freitas", stars: 5, text: "Degradê perfeito, recomendo de olhos fechados." },
      { name: "Luan Cardoso", stars: 5, text: "Atendimento rápido e preço justo pra qualidade entregue." },
      { name: "Murilo Pinto", stars: 4, text: "Gostei bastante, só achei concorrido no fim de semana." },
      { name: "Emerson Dias", stars: 5, text: "Melhor acabamento de barba que já fiz aqui na cidade." },
      { name: "Nícolas Reis", stars: 5, text: "Marquei pelo app e fui atendido na hora. Muito prático." },
      { name: "Sandro Melo", stars: 4, text: "Serviço bom, volto sim. Podia ter mais horários à noite." },
    ],
  },
  {
    key: "barbanegra",
    name: "Barba Negra Barbearia",
    desc: "No centro de Buritizeiro, especialista em barba: navalha, toalha quente e produtos de primeira. Estilo e bom papo em um só lugar.",
    phone: "(38) 98407-3040",
    barbers: ["Marcos"],
    address: {
      country: "Brasil",
      state: "MG",
      city: "Buritizeiro",
      neighborhood: "Centro",
      street: "Rua Vinte e Um de Abril",
      number: "613",
    },
    coords: [-44.9618, -17.3505],
    services: [
      { title: "Corte masculino", desc: "Corte e finalização", price: 47, dur: 40 },
      { title: "Barba", desc: "Toalha quente e navalha", price: 40, dur: 35 },
      { title: "Corte + Barba", desc: "Combo", price: 80, dur: 60 },
      { title: "Pezinho", desc: "Acabamento", price: 18, dur: 15 },
    ],
    reviews: [
      { name: "Robson Teles", stars: 5, text: "Especialistas em barba, saí renovado. Top demais!" },
      { name: "Cléber Nunes", stars: 5, text: "Ambiente estiloso e atendimento nota 10." },
      { name: "Adriano Góis", stars: 5, text: "Corte e barba impecáveis, voltarei com certeza." },
      { name: "Wesley Campos", stars: 4, text: "Muito bom, só o estacionamento que é complicado." },
    ],
  },
];

// -------------------- CLIENTES DEMO --------------------
const clientCache = new Map();
async function getClient(name) {
  if (clientCache.has(name)) return clientCache.get(name);
  const email = `${slug(name)}@${DEMO_DOMAIN}`;
  let u = await User.findOne({ email }).select("_id");
  if (!u) {
    u = await User.create({
      name,
      email,
      password: DEMO_PASSWORD,
      authProvider: "local",
      avatar: avatarUrl(name),
      city: "Pirapora",
      state: "MG",
      emailVerified: true,
    });
  }
  clientCache.set(name, u._id);
  return u._id;
}

// -------------------- LIMPEZA --------------------
async function cleanDemo() {
  const owner = await User.findOne({ email: OWNER_EMAIL }).select("_id");
  if (owner) {
    const ests = await Establishment.find({ owner: owner._id }).select("_id");
    const ids = ests.map((e) => e._id);
    if (ids.length) {
      await Review.deleteMany({ establishment: { $in: ids } });
      await Booking.deleteMany({ establishment: { $in: ids } });
      await Service.deleteMany({ establishment: { $in: ids } });
      await Availability.deleteMany({ establishment: { $in: ids } });
      await Subscription.deleteMany({ establishment: { $in: ids } });
      await Establishment.deleteMany({ _id: { $in: ids } });
    }
  }
  const esc = DEMO_DOMAIN.replace(/\./g, "\\.");
  const del = await User.deleteMany({ email: new RegExp(`@${esc}$`) });
  console.log(`🧹 Exemplos removidos (${del.deletedCount} usuários demo apagados).`);
}

// -------------------- CRIAÇÃO --------------------
async function createShop(ownerId, def, categoryId) {
  const imgs = COVERS[def.key] || [];
  const img = imgs[0] || "";
  const est = await Establishment.create({
    owner: ownerId,
    category: categoryId,
    name: `Exemplo - ${def.name}`,
    description: def.desc,
    phone: def.phone,
    segment: "beleza",
    isDemo: true,
    address: def.address,
    location: { type: "Point", coordinates: def.coords },
    photo: img, // foto de perfil = mesma imagem da capa (embutida, sempre renderiza)
    coverPhotos: imgs,
    members: [{ professional: ownerId, role: "owner", active: true }],
    professionals: def.barbers.map((b) => ({
      name: b,
      specialties: ["Corte", "Barba"],
      active: true,
      linkedUser: null,
    })),
    active: true,
  });

  // assinatura ATIVA (sem isso, a página pública bloqueia agendamentos quando
  // o gateway está configurado). Provider "" = sem cobrança real no exemplo.
  const plan = getPlan("beleza");
  await Subscription.create({
    establishment: est._id,
    owner: ownerId,
    planId: "beleza",
    billingCycle: "mensal",
    priceCents: plan ? priceForCycle(plan, "mensal") : 0,
    status: "active",
    provider: "",
    currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
  });

  // serviços
  const services = [];
  for (const s of def.services) {
    const svc = await Service.create({
      establishment: est._id,
      category: categoryId,
      title: s.title,
      description: s.desc,
      price: s.price,
      durationMinutes: s.dur,
      serviceMode: "local",
      active: true,
    });
    services.push(svc);
  }

  // agenda geral do estabelecimento (seg–sáb, 9h–19h, almoço 12h–13h30)
  await Availability.create({
    establishment: est._id,
    professional: null,
    workingHours: [1, 2, 3, 4, 5, 6].map((d) => ({
      dayOfWeek: d,
      startMinute: 540,
      endMinute: 1140,
    })),
    breaks: [{ dayOfWeek: null, startMinute: 720, endMinute: 810, label: "Almoço" }],
    minAdvanceMinutes: 60,
    maxFutureDays: 30,
  });

  // avaliações: cada uma exige um atendimento CONCLUÍDO (regra do sistema)
  let sum = 0;
  for (let i = 0; i < def.reviews.length; i++) {
    const r = def.reviews[i];
    const svc = services[i % services.length];
    const clientId = await getClient(r.name);
    const when = nextReviewDate();
    const ends = new Date(when.getTime() + svc.durationMinutes * 60000);

    const booking = await Booking.create({
      client: clientId,
      establishment: est._id,
      owner: ownerId,
      service: svc._id,
      scheduledAt: when,
      endsAt: ends,
      status: "concluido",
      completedAt: ends,
      reviewed: true,
      payment: { status: "pago", method: "dinheiro", amount: svc.price, postedToCash: true },
    });

    const rev = await Review.create({
      client: clientId,
      establishment: est._id,
      service: svc._id,
      booking: booking._id,
      professional: null,
      rating: r.stars,
      comment: r.text,
    });

    // Grava a data no passado DIRETO no banco (driver nativo), para o Mongoose
    // não sobrescrever o createdAt com a hora atual. Assim cada avaliação fica
    // com a sua data (01/10 até hoje), todas diferentes.
    await Review.collection.updateOne(
      { _id: rev._id },
      { $set: { createdAt: when, updatedAt: when } }
    );
    await Booking.collection.updateOne(
      { _id: booking._id },
      { $set: { createdAt: when, updatedAt: ends } }
    );
    sum += r.stars;
  }

  const count = def.reviews.length;
  const avg = count ? Math.round((sum / count) * 10) / 10 : 0;
  await Establishment.updateOne({ _id: est._id }, { $set: { ratingAvg: avg, ratingCount: count } });

  console.log(`  ✓ ${est.name} — ${count} avaliação(ões)${count ? `, nota ${avg}` : ""}`);
}

// -------------------- MAIN --------------------
async function run() {
  await connectDB();

  // sempre limpa os exemplos antes (torna o seed idempotente / re-executável)
  await cleanDemo();

  if (process.argv.includes("--clean")) {
    await mongoose.disconnect();
    console.log("✅ Limpeza concluída.");
    process.exit(0);
  }

  const cat = await Category.findOne({ slug: "barbearia" }).select("_id");
  if (!cat) {
    console.error(
      "❌ Categoria 'barbearia' não encontrada. Rode antes: npm run seed"
    );
    await mongoose.disconnect();
    process.exit(1);
  }

  const owner = await User.create({
    name: "ServicePro Barbearias",
    email: OWNER_EMAIL,
    password: DEMO_PASSWORD,
    authProvider: "local",
    city: "Pirapora",
    state: "MG",
    emailVerified: true,
  });

  // total de avaliações: usado para distribuir as datas (01/10 → hoje) sem repetir
  gReview = 0;
  gTotalReviews = SHOPS.reduce((n, s) => n + s.reviews.length, 0) || 1;

  console.log("💈 Criando barbearias de exemplo (Pirapora / Buritizeiro)...");
  for (const def of SHOPS) {
    await createShop(owner._id, def, cat._id);
  }

  await mongoose.disconnect();
  console.log("✅ Pronto! 5 barbearias de exemplo criadas.");
  console.log("   Para remover tudo: npx ts-node src/utils/seedDemoBarbearias.ts --clean");
  process.exit(0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
