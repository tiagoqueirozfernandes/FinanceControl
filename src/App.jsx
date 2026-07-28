import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area, Legend,
} from "recharts";
import {
  LayoutDashboard, ArrowDownCircle, ShoppingBag, Heart, TrendingUp, CalendarClock,
  BarChart3, Search, Sun, Moon, Plus, X, Trash2, AlertTriangle, Sparkles, Wallet,
  ShieldCheck, Target, Download, Upload, ChevronRight, ChevronLeft, Repeat, Landmark,
  PiggyBank, Settings, ArrowUpRight, ArrowDownRight, Info, Check, Loader2, Tags, LogOut,
} from "lucide-react";

/* ============================================================================
   FINANCE CONTROL — 100% orientado a dados reais do usuário
   Nada é assumido: toda regra de cálculo é derivada de `config`, que é
   definida no onboarding e pode ser editada a qualquer momento em
   "Configurações". Nenhum registro financeiro é criado automaticamente.

   Conta local: no primeiro uso o app pede a criação de uma senha de acesso.
   A partir daí, toda vez que o app é aberto é exigido login com essa senha
   antes de mostrar qualquer dado — os dados ficam salvos de forma
   persistente e são visíveis somente para quem faz login com a senha certa.

   Design tokens
   - Display: Sora (bold, geometric — inspirado na tipografia da XP) / Body: Inter / Mono: JetBrains Mono (números)
   - Paleta (dark): bg quase preto #0A0A0A, surface #131313, brand #FFC831 (dourado XP,
     usado em CTAs, links "Acessar" e destaques), emerald #16C98D (entradas/positivo),
     coral #F3665A (gastos/risco), indigo reservado para "investido total"
   - Signature: "Anel Patrimonial" — anéis concêntricos com as 3 metas centrais
============================================================================ */

const FONT_IMPORT_URL =
  "https://fonts.googleapis.com/css2?family=Sora:wght@600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap";

const STORAGE_KEY = "finance-control:data";
const STORAGE_KEY_LEGACY = "central-investimentos:data";

// Camada de armazenamento com fallback em cascata:
// 1) window.storage — API de artifacts do Claude.ai (só funciona publicado e em plano pago)
// 2) localStorage — funciona em navegadores normais fora do Claude.ai (ex: previews de terceiros)
// 3) memória — último recurso, dados somem ao fechar a aba, mas o app não quebra
const memoryFallbackStore = {};

async function storageGet(key) {
  if (typeof window !== "undefined" && window.storage) {
    try {
      const res = await window.storage.get(key, false);
      return { value: res ? res.value : null, tier: "claude" };
    } catch { /* segue para localStorage */ }
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return { value: window.localStorage.getItem(key), tier: "local" };
    }
  } catch { /* segue para memória */ }
  return { value: memoryFallbackStore[key] ?? null, tier: "memory" };
}

async function storageSet(key, value) {
  if (typeof window !== "undefined" && window.storage) {
    try {
      await window.storage.set(key, value, false);
      return "claude";
    } catch { /* segue para localStorage */ }
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, value);
      return "local";
    }
  } catch { /* segue para memória */ }
  memoryFallbackStore[key] = value;
  return "memory";
}

const FREQUENCIAS_LANCAMENTO = ["Diária", "Semanal", "Quinzenal", "Mensal", "Esporádica"];
const FREQUENCIAS_RENDA = ["Diária", "Semanal", "Quinzenal", "Mensal", "Anual", "Personalizada"];
const FORMAS_PAGAMENTO = ["Pix", "Débito", "Crédito", "Dinheiro", "Boleto", "Outro"];
const PRIORIDADES = ["Alta", "Média", "Baixa"];
const PERFIS_INVESTIDOR = ["Conservador", "Moderado", "Arrojado"];
const SUGESTOES_CAT_GASTO = ["Alimentação", "Transporte", "Saúde", "Lazer", "Moradia", "Educação", "Compras", "Outros"];
const SUGESTOES_CAT_ENTRADA = ["Salário", "Freelance", "Investimentos", "Presente", "Outros"];
const PALETTE = ["#F4A93B", "#6C6BFF", "#F3665A", "#16C98D", "#38BDF8", "#C084FC", "#FB923C", "#94A3B8", "#F472B6", "#22D3EE", "#A3E635", "#FCD34D"];
const CURRENCY_META = {
  BRL: { locale: "pt-BR", label: "Real brasileiro (R$)" },
  USD: { locale: "en-US", label: "Dólar americano (US$)" },
  EUR: { locale: "de-DE", label: "Euro (€)" },
  GBP: { locale: "en-GB", label: "Libra esterlina (£)" },
};
const WEEKDAYS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const WEEKS_PER_MONTH = 4.345;

/* ---------------------------------- utils --------------------------------- */

function fmtMoney(v, moeda = "BRL", casas = 0) {
  const meta = CURRENCY_META[moeda] || CURRENCY_META.BRL;
  try {
    return (isFinite(v) ? v : 0).toLocaleString(meta.locale, { style: "currency", currency: moeda, maximumFractionDigits: casas, minimumFractionDigits: 0 });
  } catch {
    return (isFinite(v) ? v : 0).toFixed(2);
  }
}
const fmtPct = (v) => `${(isFinite(v) ? v * 100 : 0).toFixed(0)}%`;
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const parseDate = (s) => (s ? new Date(s + "T12:00:00") : new Date());
const addMonths = (date, n) => { const d = new Date(date); d.setMonth(d.getMonth() + n); return d; };
const monthLabel = (date) => date.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", "");
const monthLabelLong = (date) => date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const uid = () => Math.random().toString(36).slice(2, 10);
const today = new Date();
const addDays = (date, n) => { const d = new Date(date); d.setDate(d.getDate() + n); return d; };
const weekOfMonth = (date) => Math.ceil(date.getDate() / 7);
function nextWeekday(from, weekday) {
  const d = new Date(from); d.setHours(12, 0, 0, 0);
  const diff = (weekday - d.getDay() + 7) % 7;
  return addDays(d, diff);
}
function startOfWeekCycle(refDate, weekday) {
  const d = new Date(refDate); d.setHours(0, 0, 0, 0);
  const diff = (d.getDay() - weekday + 7) % 7;
  return addDays(d, -diff);
}

function catColor(cat) {
  const s = cat || "Sem categoria";
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

function normalizarMensal(renda) {
  const v = Number(renda.valor || 0);
  switch (renda.frequencia) {
    case "Diária": return v * 30;
    case "Semanal": return v * 4.345;
    case "Quinzenal": return v * 2.1725;
    case "Mensal": return v;
    case "Anual": return v / 12;
    case "Personalizada": return v * (Number(renda.vezesPorAno || 12) / 12);
    default: return v;
  }
}

function defaultConfig() {
  return {
    onboardingCompleto: false,
    auth: null, // { nome, salt, senhaHash, enabled } — criado na primeira entrada
    moeda: "BRL",
    perfilInvestidor: "Moderado",
    rendas: [],
    categoriasGasto: [],
    categoriasEntrada: [],
    metas: { usarPadrao: true, viverDeRendaMultiplicador: 120, aporteMensalPercentual: 20, reservaMultiplicador: 3, dinheiroLivrePercentual: 30 },
    saldoMinimoConta: 0, // "colchão" fixo em R$ que o usuário sempre quer manter disponível; 0 = sem trava
    rentabilidadeEsperada: 10,
    notificacoes: { metas: true, eventos: true, orcamento: true },
    tema: "dark",
    ultimoBackupJSON: null, // ISO string da última vez que exportou um backup — usado para lembrar o usuário
  };
}

async function hashSenha(senha, salt) {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(`${salt}:${senha}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function gerarSalt() {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function buildEmptyData() {
  return {
    config: defaultConfig(),
    entradas: [], gastos: [], investimentos: [], reservaAportes: [], desejos: [], eventos: [], assinaturas: [],
  };
}

/* ------------------------------ core engine -------------------------------- */

function useFinancials(state) {
  return useMemo(() => {
    const { entradas, gastos, investimentos, reservaAportes, desejos, eventos, config } = state;
    const curYear = today.getFullYear();
    const moeda = config.moeda;
    const fmt = (v) => fmtMoney(v, moeda, 0);
    const fmtFull = (v) => fmtMoney(v, moeda, 2);

    const sum = (arr, key = "valor") => arr.reduce((a, b) => a + Number(b[key] || 0), 0);
    const inMonth = (arr, key = "data", ref = today) => arr.filter((x) => monthKey(parseDate(x[key])) === monthKey(ref));
    const inYear = (arr, key = "data") => arr.filter((x) => parseDate(x[key]).getFullYear() === curYear);

    const totalEntradasMes = sum(inMonth(entradas));
    const totalGastosMes = sum(inMonth(gastos));
    const totalEntradasAno = sum(inYear(entradas));
    const totalGastosAno = sum(inYear(gastos));
    const totalEntradasGeral = sum(entradas);
    const totalGastosGeral = sum(gastos);

    const rendasAtivas = (config.rendas || []).filter((r) => r.ativo !== false);
    const rendaMensalReferencia = rendasAtivas.reduce((a, r) => a + normalizarMensal(r), 0);
    const baseMensal = rendaMensalReferencia > 0 ? rendaMensalReferencia : totalEntradasMes;

    const valorInvestido = sum(investimentos);
    const aporteMesFeito = sum(inMonth(investimentos));
    const reservaAtual = sum(reservaAportes);
    const reservaMesFeito = sum(inMonth(reservaAportes));

    const m = config.metas || defaultConfig().metas;

    const meta1ViverDeRenda = baseMensal * m.viverDeRendaMultiplicador;
    const progressoMeta1 = meta1ViverDeRenda > 0 ? Math.min(valorInvestido / meta1ViverDeRenda, 1) : 0;

    const aporteMensalRecomendado = baseMensal * (m.aporteMensalPercentual / 100);
    const progressoAporte = aporteMensalRecomendado > 0 ? Math.min(aporteMesFeito / aporteMensalRecomendado, 1) : 0;

    const reservaMeta = baseMensal * m.reservaMultiplicador;
    const progressoReserva = reservaMeta > 0 ? Math.min(reservaAtual / reservaMeta, 1) : 0;
    const reservaCompleta = reservaAtual >= reservaMeta && reservaMeta > 0;

    const dinheiroLivre = baseMensal * (m.dinheiroLivrePercentual / 100);
    const gastoLivreUsado = totalGastosMes;
    const dinheiroLivreRestante = dinheiroLivre - gastoLivreUsado;
    const dinheiroLivreUltrapassou = Math.max(gastoLivreUsado - dinheiroLivre, 0);

    const in60 = new Date(today); in60.setDate(in60.getDate() + 60);
    const eventosProximos = eventos
      .filter((e) => parseDate(e.data) >= today && parseDate(e.data) <= in60)
      .sort((a, b) => parseDate(a.data) - parseDate(b.data));
    const provisaoEventos = sum(eventosProximos);

    const faltaReserva = Math.max(reservaMeta - reservaAtual, 0);
    const contribReservaRecomendada = reservaCompleta ? 0 : Math.min(faltaReserva, baseMensal * 0.15);

    const saldoAtual = totalEntradasGeral - totalGastosGeral - valorInvestido - reservaAtual;

    // ---------------- Saldo mínimo em conta: colchão de prioridade máxima, escolhido pelo usuário ----------------
    const saldoMinimoConta = Number(config.saldoMinimoConta || 0);
    const colchaoFaltante = Math.max(saldoMinimoConta - saldoAtual, 0);
    const progressoSaldoMinimo = saldoMinimoConta > 0 ? Math.min(Math.max(saldoAtual, 0) / saldoMinimoConta, 1) : 1;
    // enquanto o colchão não estiver completo, uma fatia da renda é reservada para reconstituí-lo
    // antes de qualquer sobra contar para a Lista de Desejos ou para o aporte de investimentos.
    const contribSaldoMinimoRecomendada = colchaoFaltante > 0 ? Math.min(colchaoFaltante, baseMensal * 0.15) : 0;

    const saldoDisponivel = baseMensal - totalGastosMes - aporteMensalRecomendado - contribReservaRecomendada - contribSaldoMinimoRecomendada - provisaoEventos / 3;


    const meses6 = Array.from({ length: 6 }, (_, i) => addMonths(today, -(5 - i)));
    const serieMensal = meses6.map((mês) => {
      const e = sum(inMonth(entradas, "data", mês));
      const g = sum(inMonth(gastos, "data", mês));
      const invAcumulado = sum(investimentos.filter((x) => parseDate(x.data) <= mês));
      const resAcumulada = sum(reservaAportes.filter((x) => parseDate(x.data) <= mês));
      return { mes: monthLabel(mês), entradas: e, gastos: g, patrimonio: invAcumulado + resAcumulada, saldo: e - g };
    });

    const taxaPoupanca = baseMensal > 0 ? (baseMensal - totalGastosMes) / baseMensal : 0;
    const taxaInvestimento = baseMensal > 0 ? aporteMesFeito / baseMensal : 0;

    const catMapGasto = {};
    inMonth(gastos).forEach((g) => { const c = g.categoria || "Sem categoria"; catMapGasto[c] = (catMapGasto[c] || 0) + Number(g.valor || 0); });
    const gastosPorCategoria = Object.entries(catMapGasto).map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor);
    const categoriaTopo = gastosPorCategoria[0];

    const patrimonioTotal = valorInvestido + reservaAtual;
    const rentabilidadePadrao = (config.rentabilidadeEsperada || 10) / 100;
    const projetar = (anos, rentabilidadeAnual = rentabilidadePadrao, aporte = aporteMensalRecomendado) => {
      const rMensal = Math.pow(1 + rentabilidadeAnual, 1 / 12) - 1;
      let v = patrimonioTotal;
      for (let i = 0; i < anos * 12; i++) v = v * (1 + rMensal) + aporte;
      return v;
    };

    // ---------------- Fluxo semanal: integra Agenda Financeira ao Dinheiro Livre ----------------
    const rendasComDia = rendasAtivas.filter((r) => r.frequencia === "Semanal" || r.frequencia === "Quinzenal");
    const temRendaSemanal = rendasComDia.length > 0;
    const gastoSemanalMedio = totalGastosMes > 0 ? totalGastosMes / 4.345 : 0;
    const aporteSemanal = aporteMensalRecomendado / 4.345;
    const reservaSemanal = contribReservaRecomendada / 4.345;
    const saldoMinimoSemanal = contribSaldoMinimoRecomendada / 4.345;
    // orçamento semanal "suavizado": sempre coerente com a renda de referência, mesmo que
    // o usuário não tenha cadastrado uma fonte de renda semanal específica (ex: salário mensal)
    const orcamentoSemanalBase = baseMensal / 4.345;

    // recebimento real previsto naquela semana, a partir das fontes de renda configuradas
    // (usado apenas como informação de "quando o dinheiro cai", não para o cálculo do limite)
    function recebimentoRealSemana(inicio) {
      let total = 0;
      rendasAtivas.forEach((r) => {
        const v = Number(r.valor || 0);
        if (r.frequencia === "Semanal") {
          total += v;
        } else if (r.frequencia === "Quinzenal") {
          const dia = r.diaSemana ?? 1;
          const proximaData = nextWeekday(today, dia);
          const refMonday = startOfWeekCycle(proximaData, 1);
          const semanasDiff = Math.round((inicio - refMonday) / (7 * 86400000));
          if (((semanasDiff % 2) + 2) % 2 === 0) total += v;
        } else if (r.frequencia === "Diária") {
          total += v * 7;
        } else if (r.frequencia === "Mensal") {
          const dia = Number(r.diaDoMes || 1);
          for (let i = 0; i < 7; i++) { if (addDays(inicio, i).getDate() === dia) total += v; }
        } else if (r.frequencia === "Anual") {
          total += v / 52;
        } else if (r.frequencia === "Personalizada") {
          total += v * (Number(r.vezesPorAno || 12) / 52);
        }
      });
      return total;
    }

    const HORIZONTE_SEMANAS = 20;
    const semanaZeroInicio = startOfWeekCycle(today, 1);
    const fluxoSemanal = Array.from({ length: HORIZONTE_SEMANAS }, (_, i) => {
      const inicio = addDays(semanaZeroInicio, i * 7);
      const fim = addDays(inicio, 6);
      const recebimentoPrevisto = recebimentoRealSemana(inicio);
      const eventosSemana = eventos
        .filter((e) => { const d = parseDate(e.data); return d >= inicio && d <= fim; })
        .sort((a, b) => parseDate(a.data) - parseDate(b.data));
      const provisaoEventosSemana = sum(eventosSemana);
      // na semana atual usamos os gastos reais já lançados; em semanas futuras, a média mensal
      const gastosRealSemana = i === 0 ? sum(gastos.filter((g) => { const d = parseDate(g.data); return d >= inicio && d <= fim; })) : null;
      const gastoConsiderado = gastosRealSemana != null ? gastosRealSemana : gastoSemanalMedio;
      const sobra = orcamentoSemanalBase - gastoConsiderado - aporteSemanal - reservaSemanal - saldoMinimoSemanal - provisaoEventosSemana;
      return { indice: i, inicio, fim, orcamentoSemanalBase, recebimentoPrevisto, gastosRealSemana, gastoConsiderado, aporteSemanal, reservaSemanal, saldoMinimoSemanal, eventosSemana, provisaoEventosSemana, sobra };
    });
    const semanaAtual = fluxoSemanal[0];
    const proximaRendaSemanal = rendasComDia[0];

    // ---------------- Visão do mês: Compras/Gastos já realizados x Agenda Financeira prevista ----------------
    const eventosRestantesMes = eventos
      .filter((e) => monthKey(parseDate(e.data)) === monthKey(today) && parseDate(e.data) >= today)
      .sort((a, b) => parseDate(a.data) - parseDate(b.data));
    const provisaoEventosMes = sum(eventosRestantesMes);
    const comprometidoMes = totalGastosMes + provisaoEventosMes;
    const sobraParaGuardarMes = baseMensal - comprometidoMes - aporteMensalRecomendado - contribReservaRecomendada - contribSaldoMinimoRecomendada;
    const semanasRestantesMes = Math.max(fluxoSemanal.filter((w) => monthKey(w.inicio) === monthKey(today)).length, 1);
    const limiteSemanalRecomendado = Math.max(sobraParaGuardarMes, 0) / semanasRestantesMes;

    // capacidade mensal "oficial" do sistema: a mesma conta usada no fluxo semanal (renda − já gasto em
    // Compras/Gastos − ainda previsto na Agenda Financeira − aporte − reserva), nunca calculada isoladamente.
    const capacidadeMensalBruta = sobraParaGuardarMes;
    const capacidadeMensal = Math.max(capacidadeMensalBruta, 0);

    const desejosComPrevisao = desejos.map((d) => {
      const restante = Math.max(d.valor - (d.valorGuardado || 0), 0);
      const percentual = d.valor > 0 ? Math.min((d.valorGuardado || 0) / d.valor, 1) : 0;
      const mesesNec = capacidadeMensal > 0 ? restante / capacidadeMensal : Infinity;
      const dataPrevista = isFinite(mesesNec) ? addMonths(today, Math.ceil(mesesNec)) : null;
      const capacidadeOtimizada = Math.max(capacidadeMensalBruta + totalGastosMes * 0.1, 0);
      const mesesOtimizado = capacidadeOtimizada > 0 ? restante / capacidadeOtimizada : Infinity;
      const ganhoMeses = isFinite(mesesNec) && isFinite(mesesOtimizado) ? Math.max(Math.round(mesesNec - mesesOtimizado), 0) : 0;
      const comprometeReserva = !reservaCompleta && d.valor > capacidadeMensal * 4;

      let previsaoSemanal = null;
      if (restante > 0) {
        let acumulado = 0;
        let agendaAcumulada = 0;
        for (let i = 0; i < fluxoSemanal.length; i++) {
          acumulado += Math.max(fluxoSemanal[i].sobra, 0);
          agendaAcumulada += fluxoSemanal[i].provisaoEventosSemana;
          if (acumulado >= restante) {
            const totalDisponivel = (d.valorGuardado || 0) + acumulado;
            const sobraPosCompra = totalDisponivel - d.valor;
            previsaoSemanal = { semana: fluxoSemanal[i], indiceSemana: i, acumulado, agendaAcumulada, totalDisponivel, sobraPosCompra };
            break;
          }
        }
      }

      return { ...d, restante, percentual, meses: mesesNec, dataPrevista, ganhoMeses, comprometeReserva, previsaoSemanal };
    });

    return {
      fmt, fmtFull, moeda,
      totalEntradasMes, totalGastosMes, totalEntradasAno, totalGastosAno, totalEntradasGeral, totalGastosGeral,
      rendaMensalReferencia, baseMensal,
      valorInvestido, aporteMesFeito, reservaAtual, reservaMesFeito,
      meta1ViverDeRenda, progressoMeta1, aporteMensalRecomendado, progressoAporte,
      reservaMeta, progressoReserva, reservaCompleta, dinheiroLivre, gastoLivreUsado,
      dinheiroLivreRestante, dinheiroLivreUltrapassou, eventosProximos, provisaoEventos,
      contribReservaRecomendada, saldoDisponivel, saldoAtual, capacidadeMensal, capacidadeMensalBruta, serieMensal,
      saldoMinimoConta, colchaoFaltante, progressoSaldoMinimo, contribSaldoMinimoRecomendada, saldoMinimoSemanal,
      taxaPoupanca, taxaInvestimento, gastosPorCategoria, categoriaTopo, patrimonioTotal,
      projetar, desejosComPrevisao, faltaReserva,
      fluxoSemanal, semanaAtual, temRendaSemanal, proximaRendaSemanal, gastoSemanalMedio, aporteSemanal, reservaSemanal, orcamentoSemanalBase,
      eventosRestantesMes, provisaoEventosMes, comprometidoMes, sobraParaGuardarMes, semanasRestantesMes, limiteSemanalRecomendado,
    };
  }, [state]);
}

function fmtDataCurta(d) { return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }); }
function fmtFaixaSemana(semana) { return `${fmtDataCurta(semana.inicio)} a ${fmtDataCurta(semana.fim)}`; }
function ordinalSemana(n) { return ["1ª", "2ª", "3ª", "4ª", "5ª"][n - 1] || `${n}ª`; }

/* ------------------------------- primitives -------------------------------- */

function ProgressBar({ value, color = "var(--accent)", track = "var(--track)", height = 8 }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div style={{ height, borderRadius: height, background: track, overflow: "hidden", width: "100%" }}>
      <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: height, transition: "width .6s cubic-bezier(.4,0,.2,1)" }} />
    </div>
  );
}
function Card({ children, className = "", style = {}, onClick }) {
  return <div className={`ci-card ${className}`} style={style} onClick={onClick}>{children}</div>;
}
function StatCard({ icon: Icon, label, value, sub, tone = "default" }) {
  return (
    <Card className="stat-card">
      <div className="stat-top"><div className={`icon-badge tone-${tone}`}><Icon size={17} strokeWidth={2} /></div></div>
      <div className="stat-value mono">{value}</div>
      <div className="stat-label">{label}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </Card>
  );
}
function WealthRings({ rings, size = 200 }) {
  const stroke = 12, gap = 4, center = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {rings.map((r, i) => {
        const radius = center - stroke / 2 - i * (stroke + gap);
        const circ = 2 * Math.PI * radius;
        const dash = circ * Math.max(0, Math.min(1, r.value));
        return (
          <g key={i} transform={`rotate(-90 ${center} ${center})`}>
            <circle cx={center} cy={center} r={radius} stroke="var(--track)" strokeWidth={stroke} fill="none" />
            <circle cx={center} cy={center} r={radius} stroke={r.color} strokeWidth={stroke} fill="none"
              strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" style={{ transition: "stroke-dasharray 1s cubic-bezier(.4,0,.2,1)" }} />
          </g>
        );
      })}
    </svg>
  );
}
function Modal({ title, onClose, children, wide }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal-panel ${wide ? "wide" : ""}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose}><X size={17} /></button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
function Field({ label, children, hint }) {
  return <label className="field"><span>{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}
function EmptyState({ icon: Icon, text, action }) {
  return <div className="empty-state"><Icon size={22} strokeWidth={1.5} /><span>{text}</span>{action}</div>;
}
function ConfirmButton({ label, confirmLabel = "Confirmar exclusão", onConfirm, className = "danger-btn" }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (armed) { const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); } }, [armed]);
  return armed ? (
    <button className={`${className} armed`} onClick={() => { onConfirm(); setArmed(false); }}>{confirmLabel}</button>
  ) : (
    <button className={className} onClick={() => setArmed(true)}>{label}</button>
  );
}
function ChartTooltip({ active, payload, label, fmt }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <div className="chart-tip-label">{label}</div>
      {payload.map((p, i) => <div key={i} className="chart-tip-row"><span className="dot" style={{ background: p.color || p.fill }} /> {p.name}: <b className="mono">{fmt(p.value)}</b></div>)}
    </div>
  );
}
function MetaRow({ label, value, color, detail }) {
  return (
    <div className="meta-row">
      <div className="meta-row-top"><span>{label}</span><span className="mono muted-sm">{fmtPct(value)}</span></div>
      <ProgressBar value={value} color={color} />
      <span className="muted-sm">{detail}</span>
    </div>
  );
}
function ChipPicker({ selected, suggestions, onAdd, onRemove }) {
  const [custom, setCustom] = useState("");
  const disponiveis = suggestions.filter((s) => !selected.includes(s));
  return (
    <div className="chip-picker">
      <div className="chip-row">
        {selected.map((c) => (
          <button key={c} className="chip chip-selected" onClick={() => onRemove(c)} style={{ borderColor: catColor(c) }}>
            {c} <X size={11} />
          </button>
        ))}
      </div>
      {disponiveis.length > 0 && (
        <div className="chip-row">
          {disponiveis.map((c) => <button key={c} className="chip" onClick={() => onAdd(c)}>+ {c}</button>)}
        </div>
      )}
      <div className="inline-form">
        <input placeholder="Nova categoria personalizada" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && custom.trim()) { onAdd(custom.trim()); setCustom(""); } }} />
        <button className="primary-btn" onClick={() => { if (custom.trim()) { onAdd(custom.trim()); setCustom(""); } }}>Adicionar</button>
      </div>
    </div>
  );
}

/* ------------------------------ renda editor -------------------------------- */

function RendaEditor({ rendas, onChange }) {
  const [form, setForm] = useState({ nome: "", valor: "", frequencia: "Mensal", vezesPorAno: 12, diaSemana: 1, diaDoMes: 5 });
  function add() {
    if (!form.nome || !form.valor) return;
    onChange([...rendas, { id: uid(), nome: form.nome, valor: Number(form.valor), frequencia: form.frequencia, vezesPorAno: Number(form.vezesPorAno), diaSemana: Number(form.diaSemana), diaDoMes: Number(form.diaDoMes), ativo: true }]);
    setForm({ nome: "", valor: "", frequencia: "Mensal", vezesPorAno: 12, diaSemana: 1, diaDoMes: 5 });
  }
  function update(id, patch) { onChange(rendas.map((r) => (r.id === id ? { ...r, ...patch } : r))); }
  function remove(id) { onChange(rendas.filter((r) => r.id !== id)); }
  const precisaDiaSemana = (freq) => freq === "Semanal" || freq === "Quinzenal";
  const precisaDiaMes = (freq) => freq === "Mensal";
  return (
    <div>
      {rendas.map((r) => (
        <div className="renda-row" key={r.id}>
          <input value={r.nome} onChange={(e) => update(r.id, { nome: e.target.value })} placeholder="Nome da fonte" />
          <input type="number" value={r.valor} onChange={(e) => update(r.id, { valor: e.target.value })} placeholder="Valor" />
          <select value={r.frequencia} onChange={(e) => update(r.id, { frequencia: e.target.value })}>
            {FREQUENCIAS_RENDA.map((f) => <option key={f}>{f}</option>)}
          </select>
          {precisaDiaSemana(r.frequencia) && (
            <select value={r.diaSemana ?? 1} onChange={(e) => update(r.id, { diaSemana: Number(e.target.value) })}>
              {WEEKDAYS.map((w, i) => <option key={w} value={i}>{w}</option>)}
            </select>
          )}
          {precisaDiaMes(r.frequencia) && (
            <input type="number" min={1} max={28} value={r.diaDoMes ?? 5} onChange={(e) => update(r.id, { diaDoMes: Number(e.target.value) })} placeholder="Dia do mês" style={{ width: 100 }} />
          )}
          {r.frequencia === "Personalizada" && <input type="number" value={r.vezesPorAno} onChange={(e) => update(r.id, { vezesPorAno: e.target.value })} placeholder="Vezes/ano" style={{ width: 90 }} />}
          <label className="mini-toggle"><input type="checkbox" checked={r.ativo !== false} onChange={(e) => update(r.id, { ativo: e.target.checked })} /> ativa</label>
          <button className="icon-btn" onClick={() => remove(r.id)}><Trash2 size={14} /></button>
        </div>
      ))}
      <div className="renda-row renda-add">
        <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex: Salário CLT" />
        <input type="number" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} placeholder="Valor" />
        <select value={form.frequencia} onChange={(e) => setForm({ ...form, frequencia: e.target.value })}>
          {FREQUENCIAS_RENDA.map((f) => <option key={f}>{f}</option>)}
        </select>
        {precisaDiaSemana(form.frequencia) && (
          <select value={form.diaSemana} onChange={(e) => setForm({ ...form, diaSemana: e.target.value })}>
            {WEEKDAYS.map((w, i) => <option key={w} value={i}>{w}</option>)}
          </select>
        )}
        {precisaDiaMes(form.frequencia) && (
          <input type="number" min={1} max={28} value={form.diaDoMes} onChange={(e) => setForm({ ...form, diaDoMes: e.target.value })} placeholder="Dia do mês" style={{ width: 100 }} />
        )}
        {form.frequencia === "Personalizada" && <input type="number" value={form.vezesPorAno} onChange={(e) => setForm({ ...form, vezesPorAno: e.target.value })} placeholder="Vezes/ano" style={{ width: 90 }} />}
        <button className="primary-btn" onClick={add}><Plus size={14} /> Adicionar</button>
      </div>
      {rendas.some((r) => precisaDiaSemana(r.frequencia) && r.ativo !== false) && (
        <p className="muted-sm" style={{ marginTop: 8 }}>
          Com uma renda semanal/quinzenal ativa, o painel passa a mostrar também o ritmo semanal — quanto pode gastar e quanto deve guardar a cada recebimento, sincronizado com o(s) dia(s) configurado(s) e com os eventos da Agenda Financeira.
        </p>
      )}
    </div>
  );
}

function ValorListEditor({ items, onChange, placeholder = "Descrição" }) {
  const [form, setForm] = useState({ nome: "", valor: "" });
  function add() {
    if (!form.valor) return;
    onChange([...items, { id: uid(), data: new Date().toISOString().slice(0, 10), valor: Number(form.valor), obs: form.nome }]);
    setForm({ nome: "", valor: "" });
  }
  function remove(id) { onChange(items.filter((i) => i.id !== id)); }
  return (
    <div>
      {items.map((i) => (
        <div className="renda-row" key={i.id}>
          <span style={{ flex: 1 }}>{i.obs || "—"}</span>
          <span className="mono">R$ {Number(i.valor).toLocaleString("pt-BR")}</span>
          <button className="icon-btn" onClick={() => remove(i.id)}><Trash2 size={14} /></button>
        </div>
      ))}
      <div className="renda-row renda-add">
        <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder={placeholder} />
        <input type="number" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} placeholder="Valor" />
        <button className="primary-btn" onClick={add}><Plus size={14} /> Adicionar</button>
      </div>
    </div>
  );
}

function MetasEditor({ metas, onChange }) {
  const padrao = defaultConfig().metas;
  return (
    <div>
      <label className="checkbox-row">
        <input type="checkbox" checked={metas.usarPadrao} onChange={(e) => onChange({ ...metas, usarPadrao: e.target.checked, ...(e.target.checked ? padrao : {}) })} />
        Usar recomendações padrão (120x renda / 20% aporte / 3x reserva / 30% livre)
      </label>
      {!metas.usarPadrao && (
        <div className="metas-editor-grid">
          <Field label="Meta viver de renda (× renda mensal)"><input type="number" value={metas.viverDeRendaMultiplicador} onChange={(e) => onChange({ ...metas, viverDeRendaMultiplicador: Number(e.target.value) })} /></Field>
          <Field label="Aporte mensal recomendado (%)"><input type="number" value={metas.aporteMensalPercentual} onChange={(e) => onChange({ ...metas, aporteMensalPercentual: Number(e.target.value) })} /></Field>
          <Field label="Reserva de emergência (× renda mensal)"><input type="number" value={metas.reservaMultiplicador} onChange={(e) => onChange({ ...metas, reservaMultiplicador: Number(e.target.value) })} /></Field>
          <Field label="Dinheiro livre (%)"><input type="number" value={metas.dinheiroLivrePercentual} onChange={(e) => onChange({ ...metas, dinheiroLivrePercentual: Number(e.target.value) })} /></Field>
        </div>
      )}
    </div>
  );
}

/* -------------------------------- onboarding -------------------------------- */

// Logo: um avião contornando uma "moeda-planeta" com um "$" ao centro.
// modo="estatico" (marca parada), "unicaVolta" (uma volta ao clicar), "continuo" (loop, telas de transição).
const ORBITA_PATH = "M 92 50 A 42 42 0 1 1 8 50 A 42 42 0 1 1 92 50";

function Planeta({ size = 32, modo = "estatico", duracao = "6s", onClick }) {
  const gradId = `coinGrad-${size}-${modo}-${onClick ? "btn" : "fx"}`;
  const conteudo = (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ overflow: "visible", flexShrink: 0 }}>
      <defs>
        <radialGradient id={gradId} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FFF1C2" />
          <stop offset="55%" stopColor="#FFC831" />
          <stop offset="100%" stopColor="#D89A0E" />
        </radialGradient>
      </defs>
      {modo !== "estatico" && <ellipse cx="50" cy="50" rx="42" ry="42" fill="none" stroke="#FFC831" strokeOpacity="0.28" strokeDasharray="1.5 4" />}
      <circle cx="50" cy="50" r="32" fill={`url(#${gradId})`} />
      <circle cx="50" cy="50" r="32" fill="none" stroke="#171100" strokeOpacity="0.18" strokeWidth="2" />
      <ellipse cx="50" cy="50" rx="32" ry="11" fill="none" stroke="#171100" strokeOpacity="0.14" strokeWidth="1.3" />
      <ellipse cx="50" cy="50" rx="13" ry="32" fill="none" stroke="#171100" strokeOpacity="0.14" strokeWidth="1.3" />
      <line x1="18" y1="50" x2="82" y2="50" stroke="#171100" strokeOpacity="0.14" strokeWidth="1.3" />
      <text x="50" y="61" textAnchor="middle" fontFamily="'Sora', sans-serif" fontWeight="800" fontSize="32" fill="#171100" fillOpacity="0.55">$</text>
      {modo === "estatico" ? (
        <g transform="translate(78 22) rotate(35)">
          <path d="M -6 -3.2 L 9.5 0 L -6 3.2 L -3 0 Z" fill="#EDEFF4" stroke="#171100" strokeWidth="0.6" strokeLinejoin="round" />
        </g>
      ) : (
        <path d="M -6 -3.2 L 9.5 0 L -6 3.2 L -3 0 Z" fill="#EDEFF4" stroke="#171100" strokeWidth="0.6" strokeLinejoin="round">
          <animateMotion dur={duracao} repeatCount={modo === "continuo" ? "indefinite" : "1"} fill="freeze" rotate="auto" path={ORBITA_PATH} />
        </path>
      )}
    </svg>
  );

  if (!onClick) return conteudo;
  return (
    <button type="button" onClick={onClick} className="logo-btn" aria-label="Ir para o Dashboard" title="Ir para o Dashboard">
      {conteudo}
    </button>
  );
}

// Logo clicável usada na sidebar: leva para o Dashboard e dá uma volta única ao redor do
// globo como feedback visual do clique.
function LogoInicio({ size, onIrParaDashboard }) {
  const [girando, setGirando] = useState(false);
  function clicar() {
    onIrParaDashboard();
    setGirando(true);
    setTimeout(() => setGirando(false), 1300);
  }
  return <Planeta size={size} modo={girando ? "unicaVolta" : "estatico"} duracao="1.1s" onClick={clicar} />;
}

const TAGLINES_VOO = [
  "Nunca foi tão fácil atingir a liberdade financeira.",
  "Voe em busca da sua liberdade financeira.",
  "Sua jornada para a liberdade financeira começa agora.",
];

function TelaDecolagem({ mensagem }) {
  const [tagline] = useState(() => mensagem || TAGLINES_VOO[Math.floor(Math.random() * TAGLINES_VOO.length)]);
  return (
    <div className="decolagem-root">
      <style>{`
        @import url('${FONT_IMPORT_URL}');
        .decolagem-root {
          min-height:100vh; width:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:26px;
          background:
            radial-gradient(circle at 22% 18%, rgba(255,200,49,0.14), transparent 45%),
            radial-gradient(circle at 82% 84%, rgba(22,201,141,0.09), transparent 45%), #0A0A0A;
          font-family:'Inter',sans-serif; color:#FFFFFF; padding:24px; text-align:center;
          animation: decolagemFade .5s ease;
        }
        @keyframes decolagemFade { from { opacity:0; } to { opacity:1; } }
        .decolagem-tagline { font-family:'Sora',sans-serif; font-weight:700; font-size:22px; max-width:440px; line-height:1.35; letter-spacing:-0.01em; }
        .decolagem-dots { display:flex; gap:7px; }
        .decolagem-dots span { width:7px; height:7px; border-radius:50%; background:#FFC831; opacity:0.35; animation: decolagemPulse 1.1s ease-in-out infinite; }
        .decolagem-dots span:nth-child(2) { animation-delay:.15s; }
        .decolagem-dots span:nth-child(3) { animation-delay:.3s; }
        @keyframes decolagemPulse { 0%,100% { opacity:0.3; transform:scale(1); } 40% { opacity:1; transform:scale(1.35); } }
      `}</style>
      <Planeta size={190} modo="continuo" duracao="4.2s" />
      <h2 className="decolagem-tagline">{tagline}</h2>
      <div className="decolagem-dots"><span /><span /><span /></div>
    </div>
  );
}

function AuthShell({ children, warning }) {
  return (
    <div className="auth-root">
      <style>{`
        @import url('${FONT_IMPORT_URL}');
        .auth-root {
          --bg:#0A0A0A; --surface:#131313; --surface-2:#1B1B1B; --border:rgba(255,255,255,0.09);
          --text:#FFFFFF; --text-muted:#9A9A9A; --track:rgba(255,255,255,0.09);
          --accent:#16C98D; --coral:#F3665A; --brand:#FFC831; --brand-ink:#171100;
          min-height:100vh; width:100%; display:flex; align-items:center; justify-content:center;
          background:
            radial-gradient(circle at 22% 18%, rgba(255,200,49,0.12), transparent 45%),
            radial-gradient(circle at 82% 84%, rgba(22,201,141,0.08), transparent 45%), var(--bg);
          padding:24px; font-family:'Inter',sans-serif; color:var(--text);
        }
        .auth-root * { box-sizing:border-box; }
        .auth-card { width:100%; max-width:400px; background:var(--surface); border:1px solid var(--border); border-radius:22px; padding:34px 32px 28px; box-shadow:0 30px 80px rgba(0,0,0,0.5); }
        .auth-warning { width:100%; max-width:400px; background:rgba(244,169,59,0.12); border:1px solid rgba(244,169,59,0.4); color:#F4A93B; font-size:12px; line-height:1.5; padding:10px 14px; border-radius:12px; margin-bottom:14px; display:flex; gap:8px; }
        .auth-brand { display:flex; align-items:center; gap:11px; margin-bottom:26px; }
        .auth-brand-mark { width:32px; height:32px; border-radius:9px; background:linear-gradient(135deg,var(--brand),#FFE499); flex-shrink:0; }
        .auth-brand span { font-family:'Sora',sans-serif; font-weight:800; font-size:16px; letter-spacing:-0.01em; }
        .auth-card h2 { font-family:'Sora',sans-serif; font-size:20px; margin:0 0 6px; }
        .auth-card p.auth-desc { font-size:13px; color:var(--text-muted); line-height:1.55; margin:0 0 22px; }
        .auth-field { display:flex; flex-direction:column; gap:6px; font-size:12.5px; color:var(--text-muted); margin-bottom:14px; }
        .auth-field span { font-weight:500; }
        .auth-field input { background:var(--surface-2); border:1px solid var(--border); border-radius:10px; padding:11px 12px; color:var(--text); font-size:13.5px; outline:none; width:100%; transition:border-color .15s; }
        .auth-field input:focus { border-color:var(--brand); }
        .auth-error { background:rgba(243,102,90,0.12); border:1px solid rgba(243,102,90,0.4); color:var(--coral); font-size:12.5px; padding:9px 12px; border-radius:10px; margin-bottom:14px; }
        .auth-submit { width:100%; background:var(--brand); color:var(--brand-ink); border:none; padding:12px; border-radius:999px; font-size:13.5px; font-weight:700; cursor:pointer; margin-top:4px; transition:filter .15s; }
        .auth-submit:hover { filter:brightness(1.08); }
        .auth-submit:disabled { opacity:0.5; cursor:not-allowed; }
        .auth-link { background:none; border:none; color:var(--text-muted); font-size:12px; cursor:pointer; text-decoration:underline; padding:0; margin-top:16px; }
        .auth-link:hover { color:var(--brand); }
        .auth-note { display:flex; gap:8px; font-size:11.5px; color:var(--text-muted); line-height:1.5; background:var(--surface-2); border-radius:10px; padding:10px 12px; margin-top:18px; }
        .auth-forgot-box { background:rgba(243,102,90,0.08); border:1px solid rgba(243,102,90,0.3); border-radius:12px; padding:14px 16px; margin-top:4px; }
        .auth-forgot-box p { font-size:12.5px; color:var(--text-muted); line-height:1.55; margin:0 0 12px; }
        .auth-restore-box { display:flex; flex-direction:column; gap:8px; background:var(--surface-2); border:1px solid var(--border); border-radius:12px; padding:12px 14px; margin-bottom:16px; font-size:12.5px; color:var(--text-muted); }
      `}</style>
      {warning && <div className="auth-warning"><AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} /><span>{warning}</span></div>}
      <div className="auth-card">
        <div className="auth-brand"><Planeta size={32} /><span>Finance Control</span></div>
        {children}
      </div>
    </div>
  );
}

function SetupAuth({ onCreated, storageTier, onImportRestore }) {
  const [nome, setNome] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [decolando, setDecolando] = useState(false);
  const fileRef = useRef(null);

  async function criar() {
    setErro("");
    if (senha.length < 4) { setErro("A senha precisa ter pelo menos 4 caracteres."); return; }
    if (senha !== confirmar) { setErro("As senhas não coincidem."); return; }
    setSalvando(true);
    const salt = gerarSalt();
    const senhaHash = await hashSenha(senha, salt);
    const auth = { nome: nome.trim(), salt, senhaHash, enabled: true };
    setDecolando(true);
    setTimeout(() => onCreated(auth), 2000);
  }

  if (decolando) return <TelaDecolagem mensagem="Voe em busca da sua liberdade financeira." />;

  return (
    <AuthShell>
      <h2>Crie sua conta</h2>
      <p className="auth-desc">Antes de começar, defina uma senha de acesso. Ela será exigida sempre que você abrir o Finance Control, para manter suas informações financeiras salvas e visíveis somente para você.</p>
      {storageTier === "memory" && (
        <div className="auth-error">
          Não foi possível acessar nenhum armazenamento persistente aqui (nem o do Claude.ai, nem o do navegador). Você pode continuar, mas os dados só vão durar enquanto esta janela estiver aberta — exporte um backup em JSON sempre que fizer alterações importantes.
        </div>
      )}
      {storageTier === "local" && (
        <div className="auth-note" style={{ marginBottom: 16, marginTop: 0 }}>
          <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>Este ambiente não tem a API de artifacts do Claude.ai, então seus dados serão salvos no armazenamento local deste navegador (localStorage). Eles ficam só neste navegador/dispositivo — exporte um backup em JSON se quiser levar para outro lugar.</span>
        </div>
      )}
      {onImportRestore && (
        <div className="auth-restore-box">
          <span>Já usou o Finance Control antes e tem um backup exportado?</span>
          <button className="ghost-btn" onClick={() => fileRef.current?.click()}><Upload size={14} /> Importar backup (JSON)</button>
          <input ref={fileRef} type="file" accept="application/json" style={{ display: "none" }} onChange={(e) => e.target.files[0] && onImportRestore(e.target.files[0])} />
        </div>
      )}
      {erro && <div className="auth-error">{erro}</div>}
      <label className="auth-field"><span>Seu nome (opcional)</span><input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Como podemos te chamar" /></label>
      <label className="auth-field"><span>Senha</span><input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Mínimo de 4 caracteres" onKeyDown={(e) => e.key === "Enter" && criar()} /></label>
      <label className="auth-field"><span>Confirmar senha</span><input type="password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} placeholder="Repita a senha" onKeyDown={(e) => e.key === "Enter" && criar()} /></label>
      <button className="auth-submit" disabled={salvando} onClick={criar}>{salvando ? "Criando..." : "Criar conta e continuar"}</button>
      <div className="auth-note">
        <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>A senha fica guardada apenas como um hash (não como texto puro) e não existe recuperação automática — se você a esquecer, será necessário redefinir os dados locais.</span>
      </div>
    </AuthShell>
  );
}

function LoginGate({ auth, onUnlock, onForgotReset }) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [mostrarEsqueci, setMostrarEsqueci] = useState(false);
  const [decolando, setDecolando] = useState(false);

  async function entrar() {
    setErro("");
    setVerificando(true);
    const hash = await hashSenha(senha, auth.salt);
    setVerificando(false);
    if (hash === auth.senhaHash) { setDecolando(true); setTimeout(onUnlock, 1700); }
    else setErro("Senha incorreta. Tente novamente.");
  }

  if (decolando) {
    return <TelaDecolagem mensagem={`${auth.nome ? `Bem-vindo de volta, ${auth.nome}! ` : "Bem-vindo de volta! "}Nunca foi tão fácil atingir a liberdade financeira.`} />;
  }

  return (
    <AuthShell>
      <h2>{auth.nome ? `Olá de novo, ${auth.nome}` : "Bem-vindo de volta"}</h2>
      <p className="auth-desc">Digite sua senha para acessar seus dados financeiros salvos neste Finance Control.</p>
      {erro && <div className="auth-error">{erro}</div>}
      {!mostrarEsqueci ? (
        <>
          <label className="auth-field"><span>Senha</span><input autoFocus type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Sua senha" onKeyDown={(e) => e.key === "Enter" && entrar()} /></label>
          <button className="auth-submit" disabled={verificando || !senha} onClick={entrar}>{verificando ? "Verificando..." : "Entrar"}</button>
          <button className="auth-link" onClick={() => setMostrarEsqueci(true)}>Esqueci minha senha</button>
        </>
      ) : (
        <div className="auth-forgot-box">
          <p>Não é possível recuperar a senha, pois ela não fica salva em texto puro. A única opção é apagar todos os dados salvos neste dispositivo e recomeçar. Se você tiver um backup em JSON exportado antes, poderá importá-lo depois de criar a nova conta.</p>
          <ConfirmButton label="Apagar dados e recomeçar" confirmLabel="Clique novamente para confirmar" onConfirm={onForgotReset} />
          <div style={{ marginTop: 10 }}><button className="auth-link" onClick={() => setMostrarEsqueci(false)}>Voltar</button></div>
        </div>
      )}
    </AuthShell>
  );
}

function Onboarding({ initialConfig, onComplete }) {
  const [step, setStep] = useState(0);
  const [config, setConfig] = useState(initialConfig);
  const [investimentosIniciais, setInvestimentosIniciais] = useState([]);
  const [reservaInicial, setReservaInicial] = useState([]);

  const steps = [
    { label: "Boas-vindas", icon: Sparkles },
    { label: "Fontes de renda", icon: ArrowDownCircle },
    { label: "Patrimônio atual", icon: Landmark },
    { label: "Metas", icon: Target },
    { label: "Categorias", icon: Tags },
    { label: "Preferências", icon: Settings },
    { label: "Resumo", icon: Check },
  ];
  const StepIcon = steps[step].icon;

  function next() { setStep((s) => Math.min(s + 1, steps.length - 1)); }
  function back() { setStep((s) => Math.max(s - 1, 0)); }
  function finish() {
    onComplete({ config: { ...config, onboardingCompleto: true }, investimentosIniciais, reservaInicial });
  }

  return (
    <div className="onboarding-root">
      <style>{`
        @import url('${FONT_IMPORT_URL}');
        .onboarding-root {
          --bg:#0A0A0A; --surface:#131313; --surface-2:#1B1B1B; --border:rgba(255,255,255,0.09);
          --text:#FFFFFF; --text-muted:#9A9A9A; --track:rgba(255,255,255,0.09);
          --accent:#16C98D; --indigo:#6C6BFF; --amber:#F4A93B; --coral:#F3665A; --brand:#FFC831; --brand-ink:#171100;
          min-height:100vh; width:100%; display:flex; align-items:center; justify-content:center;
          background:
            radial-gradient(circle at 18% 14%, rgba(255,200,49,0.10), transparent 45%),
            radial-gradient(circle at 84% 82%, rgba(22,201,141,0.08), transparent 45%), var(--bg);
          padding:32px; font-family:'Inter',sans-serif; color:var(--text);
        }
        .onboarding-root * { box-sizing:border-box; }
        .onboarding-shell { width:100%; max-width:900px; min-height:580px; max-height:88vh; background:var(--surface);
          border:1px solid var(--border); border-radius:24px; display:flex; overflow:hidden; box-shadow:0 30px 80px rgba(0,0,0,0.5); }

        .onb-rail { width:252px; flex-shrink:0; background:#000000; border-right:1px solid var(--border); padding:28px 22px; display:flex; flex-direction:column; gap:28px; }
        .onb-brand { display:flex; align-items:center; gap:10px; font-family:'Sora',sans-serif; font-weight:700; font-size:13.5px; line-height:1.25; }
        .onb-brand-mark { width:26px; height:26px; border-radius:8px; background:linear-gradient(135deg,var(--brand),#FFE499); flex-shrink:0; }
        .onb-rail-list { display:flex; flex-direction:column; gap:3px; }
        .onb-rail-item { display:flex; align-items:center; gap:11px; padding:8px; border-radius:10px; font-size:13px; color:#525A6B; transition:color .2s, background .2s; }
        .onb-rail-item.done { color:var(--text-muted); }
        .onb-rail-item.active { color:var(--text); background:rgba(255,255,255,0.05); }
        .onb-rail-dot { width:22px; height:22px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:600; background:rgba(255,255,255,0.06); flex-shrink:0; }
        .onb-rail-item.active .onb-rail-dot { background:var(--brand); color:var(--brand-ink); }
        .onb-rail-item.done .onb-rail-dot { background:rgba(22,201,141,0.18); color:var(--accent); }
        .onb-rail-note { margin-top:auto; line-height:1.55; color:var(--text-muted); font-size:12px; }

        .onb-panel { flex:1; display:flex; flex-direction:column; padding:32px 40px 24px; min-width:0; }
        .onb-progress-mobile { display:none; }
        .onb-icon-badge { width:38px; height:38px; border-radius:11px; background:rgba(255,200,49,0.15); color:var(--brand); display:flex; align-items:center; justify-content:center; margin-bottom:16px; }
        .onb-content { flex:1; overflow-y:auto; animation:onbFade .35s ease; padding-right:4px; }
        @keyframes onbFade { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:translateY(0); } }
        .onb-content h2 { font-family:'Sora',sans-serif; font-size:22px; margin:0 0 8px; letter-spacing:-0.01em; }
        .onb-content h4 { font-size:12px; text-transform:uppercase; letter-spacing:0.05em; margin:0 0 10px; color:var(--text-muted); font-weight:600; }
        .onb-desc { margin:0 0 22px; font-size:13.5px; line-height:1.6; color:var(--text-muted); max-width:480px; }
        .onb-nav { display:flex; align-items:center; justify-content:space-between; margin-top:20px; padding-top:18px; border-top:1px solid var(--border); }

        .resumo-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px 14px; }
        .resumo-item { display:flex; flex-direction:column; gap:4px; font-size:13.5px; background:var(--surface-2); border:1px solid var(--border); border-radius:12px; padding:12px 14px; }
        .resumo-item span:last-child { font-weight:600; font-family:'Sora',sans-serif; }

        .field { display:flex; flex-direction:column; gap:6px; font-size:12.5px; color:var(--text-muted); margin-bottom:13px; }
        .field span:first-child { font-weight:500; }
        .field input, .field select { width:100%; }
        .field-hint { font-size:11px; opacity:0.7; }
        select, input[type=date], input[type=number], input[type=text], input:not([type]) {
          background:var(--surface-2); border:1px solid var(--border); border-radius:10px; padding:9px 11px; color:var(--text); font-size:13px; outline:none; transition:border-color .15s;
        }
        select:focus, input:focus { border-color:var(--brand); }
        .checkbox-row { display:flex; align-items:center; gap:8px; font-size:13px; margin-bottom:11px; color:var(--text); }
        .primary-btn { display:flex; align-items:center; gap:6px; background:var(--brand); color:var(--brand-ink); border:none; padding:10px 18px; border-radius:999px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap; transition:filter .15s; }
        .primary-btn:hover { filter:brightness(1.08); }
        .ghost-btn { display:flex; align-items:center; gap:8px; background:var(--surface-2); border:1px solid var(--border); color:var(--text); padding:10px 16px; border-radius:999px; font-size:12.5px; cursor:pointer; }
        .ghost-btn:hover { border-color:var(--brand); color:var(--brand); }
        .icon-btn { background:none; border:none; color:var(--text-muted); cursor:pointer; padding:6px; border-radius:8px; display:flex; }
        .icon-btn:hover { background:var(--track); color:var(--text); }
        .mono { font-family:'JetBrains Mono',monospace; }
        .muted-sm { color:var(--text-muted); font-size:12.5px; }

        .renda-row { display:flex; gap:8px; align-items:center; padding:9px 0; border-bottom:1px solid var(--border); flex-wrap:wrap; }
        .renda-row input:not([type=checkbox]) { flex:2 1 130px; }
        .renda-row input[type=number] { flex:1 1 90px; }
        .renda-row select { flex:1 1 118px; }
        .renda-row.renda-add { border-bottom:none; padding-top:12px; }
        .mini-toggle { display:flex; align-items:center; gap:5px; font-size:11.5px; color:var(--text-muted); white-space:nowrap; }

        .metas-editor-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:2px 14px; }

        .chip-picker { display:flex; flex-direction:column; gap:10px; }
        .chip-row { display:flex; gap:8px; flex-wrap:wrap; }
        .chip { border:1px dashed var(--border); background:var(--surface-2); color:var(--text-muted); padding:6px 12px; border-radius:20px; font-size:12.5px; cursor:pointer; display:flex; align-items:center; gap:6px; }
        .chip-selected { border-style:solid; color:var(--text); background:var(--surface-2); }
        .inline-form { display:flex; gap:8px; margin-top:2px; }
        .inline-form input { flex:1; }

        @media (max-width:720px) {
          .onboarding-shell { flex-direction:column; max-height:none; max-width:480px; }
          .onb-rail { width:100%; flex-direction:row; align-items:center; padding:16px 18px; gap:14px; }
          .onb-rail-list { display:none; }
          .onb-rail-note { display:none; }
          .onb-progress-mobile { display:block; flex:1; height:4px; background:var(--track); border-radius:4px; overflow:hidden; margin-left:auto; }
          .onb-progress-fill { height:100%; background:linear-gradient(90deg,var(--brand),#FFE499); border-radius:4px; transition:width .4s; }
          .onb-panel { padding:24px 22px 20px; }
        }
      `}</style>
      <div className="onboarding-shell">
        <aside className="onb-rail">
          <div className="onb-brand"><Planeta size={26} /><span>Finance<br />Control</span></div>
          <div className="onb-progress-mobile"><div className="onb-progress-fill" style={{ width: `${(step / (steps.length - 1)) * 100}%` }} /></div>
          <div className="onb-rail-list">
            {steps.map((s, i) => (
              <div key={s.label} className={`onb-rail-item ${i === step ? "active" : ""} ${i < step ? "done" : ""}`}>
                <div className="onb-rail-dot">{i < step ? <Check size={12} /> : i + 1}</div>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
          <p className="onb-rail-note">Nada aqui é definitivo — tudo pode ser alterado depois em Configurações.</p>
        </aside>

        <div className="onb-panel">
          <div className="onb-content">
            <div className="onb-icon-badge"><StepIcon size={19} /></div>

            {step === 0 && (
              <>
                <h2>Vamos configurar seu Finance Control</h2>
                <p className="onb-desc">Nenhum dado é criado automaticamente — tudo o que você configurar aqui pode ser alterado depois em Configurações. Vamos começar com o essencial.</p>
                <Field label="Moeda utilizada">
                  <select value={config.moeda} onChange={(e) => setConfig({ ...config, moeda: e.target.value })}>
                    {Object.entries(CURRENCY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </Field>
                <Field label="Perfil de investidor">
                  <select value={config.perfilInvestidor} onChange={(e) => setConfig({ ...config, perfilInvestidor: e.target.value })}>
                    {PERFIS_INVESTIDOR.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </Field>
              </>
            )}

            {step === 1 && (
              <>
                <h2>Suas fontes de renda</h2>
                <p className="onb-desc">Cadastre cada fonte com sua frequência real de recebimento. Isso define sua "renda de referência", base de todas as metas do sistema. Pode deixar em branco e preencher depois.</p>
                <RendaEditor rendas={config.rendas} onChange={(rendas) => setConfig({ ...config, rendas })} />
              </>
            )}

            {step === 2 && (
              <>
                <h2>Patrimônio atual</h2>
                <p className="onb-desc">Informe o que você já possui hoje — nada será estimado por você.</p>
                <h4>Investimentos atuais</h4>
                <ValorListEditor items={investimentosIniciais} onChange={setInvestimentosIniciais} placeholder="Ex: Tesouro Direto" />
                <h4 style={{ marginTop: 18 }}>Reserva de emergência atual</h4>
                <ValorListEditor items={reservaInicial} onChange={setReservaInicial} placeholder="Ex: Poupança / CDB liquidez diária" />
              </>
            )}

            {step === 3 && (
              <>
                <h2>Metas financeiras</h2>
                <p className="onb-desc">Use as regras recomendadas ou defina as suas próprias — nada é fixo.</p>
                <MetasEditor metas={config.metas} onChange={(metas) => setConfig({ ...config, metas })} />
                <Field label="Saldo mínimo que você sempre quer manter na conta" hint="prioridade máxima do sistema: enquanto esse valor não estiver garantido, ele é reconstituído antes de liberar dinheiro para a Lista de Desejos. Deixe 0 se não quiser essa trava.">
                  <input type="number" value={config.saldoMinimoConta} onChange={(e) => setConfig({ ...config, saldoMinimoConta: Number(e.target.value) })} />
                </Field>
                <Field label="Rentabilidade média anual esperada dos investimentos (%)" hint="usada nas projeções e no simulador">
                  <input type="number" value={config.rentabilidadeEsperada} onChange={(e) => setConfig({ ...config, rentabilidadeEsperada: Number(e.target.value) })} />
                </Field>
              </>
            )}

            {step === 4 && (
              <>
                <h2>Categorias personalizadas</h2>
                <p className="onb-desc">Escolha sugestões ou crie as suas. Nenhuma categoria é adicionada sem sua ação.</p>
                <h4>Categorias de gastos</h4>
                <ChipPicker selected={config.categoriasGasto} suggestions={SUGESTOES_CAT_GASTO}
                  onAdd={(c) => setConfig({ ...config, categoriasGasto: [...config.categoriasGasto, c] })}
                  onRemove={(c) => setConfig({ ...config, categoriasGasto: config.categoriasGasto.filter((x) => x !== c) })} />
                <h4 style={{ marginTop: 18 }}>Categorias de entradas</h4>
                <ChipPicker selected={config.categoriasEntrada} suggestions={SUGESTOES_CAT_ENTRADA}
                  onAdd={(c) => setConfig({ ...config, categoriasEntrada: [...config.categoriasEntrada, c] })}
                  onRemove={(c) => setConfig({ ...config, categoriasEntrada: config.categoriasEntrada.filter((x) => x !== c) })} />
              </>
            )}

            {step === 5 && (
              <>
                <h2>Preferências</h2>
                <p className="onb-desc">Personalize a aparência e os alertas exibidos no painel.</p>
                <Field label="Tema visual">
                  <select value={config.tema} onChange={(e) => setConfig({ ...config, tema: e.target.value })}>
                    <option value="dark">Escuro</option><option value="light">Claro</option>
                  </select>
                </Field>
                <h4 style={{ marginTop: 6 }}>Notificações no painel</h4>
                <label className="checkbox-row"><input type="checkbox" checked={config.notificacoes.metas} onChange={(e) => setConfig({ ...config, notificacoes: { ...config.notificacoes, metas: e.target.checked } })} /> Alertas de metas (ex: reserva incompleta)</label>
                <label className="checkbox-row"><input type="checkbox" checked={config.notificacoes.eventos} onChange={(e) => setConfig({ ...config, notificacoes: { ...config.notificacoes, eventos: e.target.checked } })} /> Alertas de eventos próximos na agenda</label>
                <label className="checkbox-row"><input type="checkbox" checked={config.notificacoes.orcamento} onChange={(e) => setConfig({ ...config, notificacoes: { ...config.notificacoes, orcamento: e.target.checked } })} /> Alertas de orçamento por categoria</label>
              </>
            )}

            {step === 6 && (
              <>
                <h2>Tudo pronto</h2>
                <p className="onb-desc">Confira o resumo. Você pode alterar qualquer item depois em Configurações.</p>
                <div className="resumo-grid">
                  <div className="resumo-item"><span className="muted-sm">Moeda</span><span>{CURRENCY_META[config.moeda].label}</span></div>
                  <div className="resumo-item"><span className="muted-sm">Perfil</span><span>{config.perfilInvestidor}</span></div>
                  <div className="resumo-item"><span className="muted-sm">Fontes de renda</span><span>{config.rendas.length}</span></div>
                  <div className="resumo-item"><span className="muted-sm">Investimentos iniciais</span><span>{investimentosIniciais.length} itens</span></div>
                  <div className="resumo-item"><span className="muted-sm">Reserva inicial</span><span>{reservaInicial.length} itens</span></div>
                  <div className="resumo-item"><span className="muted-sm">Categorias</span><span>{config.categoriasGasto.length + config.categoriasEntrada.length}</span></div>
                  <div className="resumo-item"><span className="muted-sm">Rentabilidade esperada</span><span>{config.rentabilidadeEsperada}% a.a.</span></div>
                  <div className="resumo-item"><span className="muted-sm">Saldo mínimo protegido</span><span>{config.saldoMinimoConta > 0 ? CURRENCY_META[config.moeda].label.split(" ")[0] + " " + config.saldoMinimoConta : "não definido"}</span></div>
                </div>
              </>
            )}
          </div>

          <div className="onb-nav">
            {step > 0 ? <button className="ghost-btn" onClick={back}><ChevronLeft size={15} /> Voltar</button> : <span />}
            {step < steps.length - 1
              ? <button className="primary-btn" onClick={next}>Continuar <ChevronRight size={15} /></button>
              : <button className="primary-btn" onClick={finish}><Check size={15} /> Concluir configuração</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- tabs ----------------------------------- */

function DashboardTab({ f, state, setTab }) {
  const notif = state.config.notificacoes;
  const semRenda = f.rendaMensalReferencia === 0 && f.totalEntradasMes === 0;
  return (
    <div className="grid-dashboard">
      {semRenda && (
        <Card className="hint-card span-4">
          <Info size={16} />
          <span>Nenhuma renda configurada ainda — as metas ficarão zeradas até você cadastrar suas fontes de renda em <b onClick={() => setTab("config")} style={{ cursor: "pointer", textDecoration: "underline" }}>Configurações</b> ou registrar uma entrada.</span>
        </Card>
      )}
      <div className="stats-row">
        <StatCard icon={Wallet} label="Saldo atual" value={f.fmt(f.saldoAtual)} />
        <StatCard icon={ArrowDownCircle} label="Entradas do mês" value={f.fmt(f.totalEntradasMes)} tone="emerald" />
        <StatCard icon={ShoppingBag} label="Gastos do mês" value={f.fmt(f.totalGastosMes)} tone="coral" />
        <StatCard icon={TrendingUp} label="Investido (total)" value={f.fmt(f.valorInvestido)} tone="indigo" />
        <StatCard icon={Sparkles} label="Disponível p/ gastar" value={f.fmt(Math.max(f.saldoDisponivel, 0))} tone="amber" />
        <StatCard icon={ShieldCheck} label="Reserva de emergência" value={f.fmt(f.reservaAtual)} sub={`${fmtPct(f.progressoReserva)} da meta`} tone={f.reservaCompleta ? "emerald" : "coral"} />
      </div>

      <Card className="span-2 rings-card">
        <div className="card-head"><h3>Anel patrimonial</h3><span className="muted-sm">visão consolidada das 3 metas centrais</span></div>
        <div className="rings-row">
          <WealthRings rings={[{ value: f.progressoReserva, color: "#F3665A" }, { value: f.progressoAporte, color: "#FFC831" }, { value: f.progressoMeta1, color: "#16C98D" }]} />
          <div className="rings-legend">
            <div className="legend-row"><span className="dot" style={{ background: "#F3665A" }} /> Reserva de emergência — {fmtPct(f.progressoReserva)}</div>
            <div className="legend-row"><span className="dot" style={{ background: "#FFC831" }} /> Aporte mensal — {fmtPct(f.progressoAporte)}</div>
            <div className="legend-row"><span className="dot" style={{ background: "#16C98D" }} /> Viver de renda — {fmtPct(f.progressoMeta1)}</div>
          </div>
        </div>
      </Card>

      <Card className="span-2">
        <div className="card-head"><h3>Evolução patrimonial</h3><span className="muted-sm">últimos 6 meses</span></div>
        {f.patrimonioTotal === 0 && f.serieMensal.every((s) => s.patrimonio === 0) ? (
          <EmptyState icon={TrendingUp} text="Registre investimentos ou reserva para ver a evolução aqui." />
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={f.serieMensal}>
              <defs><linearGradient id="gradPatrimonio" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#16C98D" stopOpacity={0.35} /><stop offset="100%" stopColor="#16C98D" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="mes" tick={{ fill: "var(--text-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip content={<ChartTooltip fmt={f.fmt} />} />
              <Area type="monotone" dataKey="patrimonio" stroke="#16C98D" strokeWidth={2.5} fill="url(#gradPatrimonio)" name="Patrimônio" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </Card>

      <Card>
        <div className="card-head"><h3>Metas em progresso</h3></div>
        <MetaRow label="Reserva de emergência" value={f.progressoReserva} color="#F3665A" detail={`${f.fmt(f.reservaAtual)} / ${f.fmt(f.reservaMeta)}`} />
        <MetaRow label="Aporte do mês" value={f.progressoAporte} color="#FFC831" detail={`${f.fmt(f.aporteMesFeito)} / ${f.fmt(f.aporteMensalRecomendado)}`} />
        <MetaRow label="Viver de renda" value={f.progressoMeta1} color="#16C98D" detail={`${f.fmt(f.valorInvestido)} / ${f.fmt(f.meta1ViverDeRenda)}`} />
        <MetaRow label="Dinheiro livre" value={f.dinheiroLivre > 0 ? f.gastoLivreUsado / f.dinheiroLivre : 0} color="#F4A93B" detail={`${f.fmt(f.gastoLivreUsado)} / ${f.fmt(f.dinheiroLivre)}`} />
      </Card>

      <Card>
        <div className="card-head"><h3>Próximos eventos</h3><button className="link-btn" onClick={() => setTab("agenda")}>ver agenda <ChevronRight size={14} /></button></div>
        {f.eventosProximos.length === 0 && <EmptyState icon={CalendarClock} text="Nenhum evento cadastrado nos próximos 60 dias." />}
        {f.eventosProximos.slice(0, 4).map((e) => (
          <div key={e.id} className="timeline-item"><div className="timeline-dot" /><div className="timeline-content"><div className="timeline-title">{e.nome}</div><div className="muted-sm">{parseDate(e.data).toLocaleDateString("pt-BR")} · {f.fmt(e.valor)}</div></div></div>
        ))}
      </Card>

      <Card className="span-2">
        <div className="card-head"><h3>Lista de desejos</h3><button className="link-btn" onClick={() => setTab("desejos")}>ver todos <ChevronRight size={14} /></button></div>
        {f.desejosComPrevisao.length === 0 && <EmptyState icon={Heart} text="Sua lista de desejos está vazia." />}
        <div className="wish-mini-row">
          {f.desejosComPrevisao.slice(0, 3).map((d) => (
            <div key={d.id} className="wish-mini">
              <div className="wish-mini-top"><span>{d.nome}</span><span className="mono muted-sm">{f.fmt(d.valor)}</span></div>
              <ProgressBar value={d.percentual} color="#6C6BFF" height={6} />
              <span className="muted-sm">{d.percentual >= 1 ? "Pronto para comprar" : d.previsaoSemanal ? `semana de ${fmtFaixaSemana(d.previsaoSemanal.semana)}` : isFinite(d.meses) ? `previsão: ${monthLabelLong(d.dataPrevista)}` : f.capacidadeMensalBruta < 0 ? "gastos + agenda superam a renda" : "sem previsão ainda"}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="card-head"><h3>Entradas x Gastos</h3></div>
        <ResponsiveContainer width="100%" height={170}>
          <BarChart data={f.serieMensal}>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis dataKey="mes" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis hide />
            <Tooltip content={<ChartTooltip fmt={f.fmt} />} />
            <Bar dataKey="entradas" fill="#16C98D" radius={[4, 4, 0, 0]} name="Entradas" />
            <Bar dataKey="gastos" fill="#F3665A" radius={[4, 4, 0, 0]} name="Gastos" />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}

function EntradasTab({ state, setState, f }) {
  const [open, setOpen] = useState(false);
  const cats = state.config.categoriasEntrada;
  function blank() { return { data: new Date().toISOString().slice(0, 10), valor: "", categoria: "", origem: "", obs: "", recorrente: false, frequencia: "Mensal" }; }
  const [form, setForm] = useState(blank());
  function save() {
    if (!form.valor || !form.origem) return;
    setState((s) => ({
      ...s,
      config: form.categoria && !s.config.categoriasEntrada.includes(form.categoria) ? { ...s.config, categoriasEntrada: [...s.config.categoriasEntrada, form.categoria] } : s.config,
      entradas: [{ id: uid(), ...form, valor: Number(form.valor) }, ...s.entradas],
    }));
    setForm(blank()); setOpen(false);
  }
  function remove(id) { setState((s) => ({ ...s, entradas: s.entradas.filter((e) => e.id !== id) })); }
  const ordenadas = [...state.entradas].sort((a, b) => parseDate(b.data) - parseDate(a.data));

  return (
    <div className="tab-body">
      <div className="stats-row">
        <StatCard icon={ArrowDownCircle} label="Total do mês" value={f.fmt(f.totalEntradasMes)} tone="emerald" />
        <StatCard icon={ArrowDownCircle} label="Total do ano" value={f.fmt(f.totalEntradasAno)} tone="emerald" />
        <StatCard icon={ArrowDownCircle} label="Acumulado geral" value={f.fmt(f.totalEntradasGeral)} />
      </div>
      <Card>
        <div className="card-head"><h3>Histórico de entradas</h3><button className="primary-btn" onClick={() => setOpen(true)}><Plus size={15} /> Nova entrada</button></div>
        <div className="table">
          <div className="table-head"><span>Data</span><span>Origem</span><span>Categoria</span><span>Recorrência</span><span>Valor</span><span /></div>
          {ordenadas.length === 0 && <EmptyState icon={ArrowDownCircle} text="Nenhuma entrada registrada ainda. Cadastre a primeira." />}
          {ordenadas.map((e) => (
            <div className="table-row" key={e.id}>
              <span className="muted-sm">{parseDate(e.data).toLocaleDateString("pt-BR")}</span>
              <span>{e.origem}{e.obs ? <span className="muted-sm"> · {e.obs}</span> : null}</span>
              <span>{e.categoria ? <span className="pill" style={{ background: `${catColor(e.categoria)}22`, color: catColor(e.categoria) }}>{e.categoria}</span> : <span className="muted-sm">—</span>}</span>
              <span className="muted-sm">{e.recorrente ? <><Repeat size={12} /> {e.frequencia}</> : "Única"}</span>
              <span className="mono positive">+{f.fmt(e.valor)}</span>
              <button className="icon-btn" onClick={() => remove(e.id)}><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      </Card>

      {open && (
        <Modal title="Registrar entrada" onClose={() => setOpen(false)}>
          <Field label="Data"><input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></Field>
          <Field label="Valor"><input type="number" placeholder="0,00" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} /></Field>
          <Field label="Origem"><input placeholder="Ex: Salário, Freelance..." value={form.origem} onChange={(e) => setForm({ ...form, origem: e.target.value })} /></Field>
          <Field label="Categoria" hint="digite para criar uma nova"><input list="cats-entrada" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
            <datalist id="cats-entrada">{cats.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Observações"><input value={form.obs} onChange={(e) => setForm({ ...form, obs: e.target.value })} /></Field>
          <label className="checkbox-row"><input type="checkbox" checked={form.recorrente} onChange={(e) => setForm({ ...form, recorrente: e.target.checked })} /> Recorrente</label>
          {form.recorrente && <Field label="Frequência"><select value={form.frequencia} onChange={(e) => setForm({ ...form, frequencia: e.target.value })}>{FREQUENCIAS_LANCAMENTO.map((c) => <option key={c}>{c}</option>)}</select></Field>}
          <button className="primary-btn full" onClick={save}>Salvar entrada</button>
        </Modal>
      )}
    </div>
  );
}

function GastosTab({ state, setState, f }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("Todas");
  const cats = state.config.categoriasGasto;
  function blank() { return { data: new Date().toISOString().slice(0, 10), valor: "", categoria: "", formaPagamento: "Pix", descricao: "", parcelado: false, parcelas: 1 }; }
  const [form, setForm] = useState(blank());
  function save() {
    if (!form.valor || !form.descricao) return;
    setState((s) => ({
      ...s,
      config: form.categoria && !s.config.categoriasGasto.includes(form.categoria) ? { ...s.config, categoriasGasto: [...s.config.categoriasGasto, form.categoria] } : s.config,
      gastos: [{ id: uid(), ...form, valor: Number(form.valor), parcelas: Number(form.parcelas) }, ...s.gastos],
    }));
    setForm(blank()); setOpen(false);
  }
  function remove(id) { setState((s) => ({ ...s, gastos: s.gastos.filter((g) => g.id !== id) })); }
  const filtradas = state.gastos
    .filter((g) => (filtroCategoria === "Todas" ? true : (g.categoria || "Sem categoria") === filtroCategoria))
    .filter((g) => g.descricao.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => parseDate(b.data) - parseDate(a.data));
  const categoriasExistentes = Array.from(new Set(state.gastos.map((g) => g.categoria || "Sem categoria")));

  return (
    <div className="tab-body">
      <div className="stats-row">
        <StatCard icon={ShoppingBag} label="Total do mês" value={f.fmt(f.totalGastosMes)} tone="coral" />
        <StatCard icon={ShoppingBag} label="Total do ano" value={f.fmt(f.totalGastosAno)} tone="coral" />
        <StatCard icon={Sparkles} label="Categoria que mais consome" value={f.categoriaTopo?.categoria || "—"} sub={f.categoriaTopo ? f.fmt(f.categoriaTopo.valor) : ""} tone="amber" />
      </div>

      <Card>
        <div className="card-head"><h3>Gastos por categoria (mês)</h3></div>
        {f.gastosPorCategoria.length === 0 ? <EmptyState icon={ShoppingBag} text="Registre gastos para ver a distribuição por categoria." /> : (
          <ResponsiveContainer width="100%" height={190}>
            <PieChart>
              <Pie data={f.gastosPorCategoria} dataKey="valor" nameKey="categoria" innerRadius={50} outerRadius={78} paddingAngle={2}>
                {f.gastosPorCategoria.map((entry, i) => <Cell key={i} fill={catColor(entry.categoria)} stroke="none" />)}
              </Pie>
              <Tooltip content={<ChartTooltip fmt={f.fmt} />} />
              <Legend wrapperStyle={{ fontSize: 12, color: "var(--text-muted)" }} />
            </PieChart>
          </ResponsiveContainer>
        )}
      </Card>

      <Card>
        <div className="card-head"><h3>Histórico de gastos</h3><button className="primary-btn" onClick={() => setOpen(true)}><Plus size={15} /> Novo gasto</button></div>
        <div className="filters-row">
          <div className="search-box"><Search size={14} /><input placeholder="Buscar descrição..." value={query} onChange={(e) => setQuery(e.target.value)} /></div>
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
            <option>Todas</option>
            {categoriasExistentes.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="table">
          <div className="table-head"><span>Data</span><span>Descrição</span><span>Categoria</span><span>Pagamento</span><span>Valor</span><span /></div>
          {filtradas.length === 0 && <EmptyState icon={ShoppingBag} text="Nenhum gasto encontrado." />}
          {filtradas.map((g) => (
            <div className="table-row" key={g.id}>
              <span className="muted-sm">{parseDate(g.data).toLocaleDateString("pt-BR")}</span>
              <span>{g.descricao}{g.parcelado ? <span className="muted-sm"> · {g.parcelas}x</span> : null}</span>
              <span>{g.categoria ? <span className="pill" style={{ background: `${catColor(g.categoria)}22`, color: catColor(g.categoria) }}>{g.categoria}</span> : <span className="muted-sm">—</span>}</span>
              <span className="muted-sm">{g.formaPagamento}</span>
              <span className="mono negative">−{f.fmt(g.valor)}</span>
              <button className="icon-btn" onClick={() => remove(g.id)}><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      </Card>

      {open && (
        <Modal title="Registrar gasto" onClose={() => setOpen(false)}>
          <Field label="Data"><input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></Field>
          <Field label="Valor"><input type="number" placeholder="0,00" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} /></Field>
          <Field label="Descrição"><input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></Field>
          <Field label="Categoria" hint="digite para criar uma nova"><input list="cats-gasto" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
            <datalist id="cats-gasto">{cats.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Forma de pagamento"><select value={form.formaPagamento} onChange={(e) => setForm({ ...form, formaPagamento: e.target.value })}>{FORMAS_PAGAMENTO.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <label className="checkbox-row"><input type="checkbox" checked={form.parcelado} onChange={(e) => setForm({ ...form, parcelado: e.target.checked })} /> Parcelado</label>
          {form.parcelado && <Field label="Quantidade de parcelas"><input type="number" min={2} value={form.parcelas} onChange={(e) => setForm({ ...form, parcelas: e.target.value })} /></Field>}
          <button className="primary-btn full" onClick={save}>Salvar gasto</button>
        </Modal>
      )}
    </div>
  );
}

function DesejosTab({ state, setState, f }) {
  const [open, setOpen] = useState(false);
  function blank() { return { nome: "", valor: "", valorGuardado: "", prioridade: "Média", categoria: "", obs: "" }; }
  const [form, setForm] = useState(blank());
  function save() {
    if (!form.nome || !form.valor) return;
    setState((s) => ({ ...s, desejos: [{ id: uid(), ...form, valor: Number(form.valor), valorGuardado: Number(form.valorGuardado || 0) }, ...s.desejos] }));
    setForm(blank()); setOpen(false);
  }
  function remove(id) { setState((s) => ({ ...s, desejos: s.desejos.filter((d) => d.id !== id) })); }

  return (
    <div className="tab-body">
      <Card className="hint-card"><Info size={16} /><span>Capacidade estimada para poupar: <b className="mono">{f.fmt(f.capacidadeMensal)}</b>/mês (~<b className="mono">{f.fmt(f.orcamentoSemanalBase - f.gastoSemanalMedio - f.aporteSemanal - f.reservaSemanal - f.saldoMinimoSemanal)}</b>/semana), já considerando reserva, aportes, o que está previsto na sua Agenda Financeira{f.saldoMinimoConta > 0 ? <> e o saldo mínimo de <b className="mono">{f.fmt(f.saldoMinimoConta)}</b> que você quer sempre manter na conta</> : null}.</span></Card>
      <div className="card-head" style={{ margin: "4px 2px 8px" }}><h3>Sua lista de desejos</h3><button className="primary-btn" onClick={() => setOpen(true)}><Plus size={15} /> Novo item</button></div>
      <div className="wish-grid">
        {f.desejosComPrevisao.length === 0 && <EmptyState icon={Heart} text="Adicione o primeiro item da sua lista de desejos." />}
        {f.desejosComPrevisao.map((d) => (
          <Card key={d.id} className="wish-card">
            <div className="wish-card-top">
              <div><div className="wish-name">{d.nome}</div><span className={`pill prio-${d.prioridade}`}>{d.prioridade}</span>{d.categoria && <span className="pill">{d.categoria}</span>}</div>
              <button className="icon-btn" onClick={() => remove(d.id)}><Trash2 size={14} /></button>
            </div>
            <div className="wish-value mono">{f.fmt(d.valor)}</div>
            <ProgressBar value={d.percentual} color="#6C6BFF" />
            <div className="wish-meta"><span className="muted-sm">{fmtPct(d.percentual)} concluído</span><span className="muted-sm">falta {f.fmt(d.restante)}</span></div>
            <div className="wish-prediction">
              {d.percentual >= 1 ? <span className="predict-ok"><Sparkles size={14} /> Pronto para comprar!</span>
                : d.previsaoSemanal ? (
                  <>
                    <span>
                      Você poderá comprar na semana de <b>{fmtFaixaSemana(d.previsaoSemanal.semana)}</b> ({ordinalSemana(weekOfMonth(d.previsaoSemanal.semana.inicio))} semana de {monthLabelLong(d.previsaoSemanal.semana.inicio)}){f.temRendaSemanal && f.proximaRendaSemanal ? <>, logo após o recebimento de {f.proximaRendaSemanal.nome} na {WEEKDAYS[f.proximaRendaSemanal.diaSemana ?? 1]}</> : null}.
                    </span>
                    <div className="muted-sm" style={{ marginTop: 5 }}>
                      Em {d.previsaoSemanal.indiceSemana + 1} {d.previsaoSemanal.indiceSemana === 0 ? "semana" : "semanas"}, já descontando {f.fmt(d.previsaoSemanal.agendaAcumulada)} comprometidos na sua Agenda Financeira nesse período, você deve ter <b className="mono">{f.fmt(d.previsaoSemanal.totalDisponivel)}</b> guardado. Depois de comprar por {f.fmt(d.valor)}, sobram <b className="mono">{f.fmt(d.previsaoSemanal.sobraPosCompra)}</b>{f.saldoMinimoConta > 0 ? <> além do seu saldo mínimo de {f.fmt(f.saldoMinimoConta)}, que já fica protegido nesse cálculo</> : null}.
                    </div>
                  </>
                ) : isFinite(d.meses) ? <span>Você poderá comprar aproximadamente em <b>{monthLabelLong(d.dataPrevista)}</b>.</span>
                : f.capacidadeMensalBruta < 0 ? (
                  <span className="negative">Sem previsão possível: seus gastos já lançados em Compras/Gastos somados aos compromissos da Agenda Financeira superam sua renda em <b className="mono">{f.fmt(Math.abs(f.capacidadeMensalBruta))}</b>/mês. Reduza gastos ou revise a Agenda para liberar capacidade.</span>
                ) : <span className="muted-sm">Ainda sem capacidade de poupança prevista — configure sua renda.</span>}
            </div>
            {d.ganhoMeses > 0 && d.percentual < 1 && <div className="wish-suggestion"><Sparkles size={13} /> Reduzindo gastos em 10%, compre {d.ganhoMeses} {d.ganhoMeses === 1 ? "mês" : "meses"} antes.</div>}
            {d.comprometeReserva && state.config.notificacoes.metas && <div className="wish-alert"><AlertTriangle size={13} /> Esta compra pode comprometer sua reserva de emergência.</div>}
            {d.obs && <div className="muted-sm wish-obs">{d.obs}</div>}
          </Card>
        ))}
      </div>

      {open && (
        <Modal title="Novo item da lista de desejos" onClose={() => setOpen(false)}>
          <Field label="Nome"><input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></Field>
          <Field label="Valor"><input type="number" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} /></Field>
          <Field label="Já guardado"><input type="number" value={form.valorGuardado} onChange={(e) => setForm({ ...form, valorGuardado: e.target.value })} /></Field>
          <Field label="Prioridade"><select value={form.prioridade} onChange={(e) => setForm({ ...form, prioridade: e.target.value })}>{PRIORIDADES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Categoria"><input value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} /></Field>
          <Field label="Observações"><input value={form.obs} onChange={(e) => setForm({ ...form, obs: e.target.value })} /></Field>
          <button className="primary-btn full" onClick={save}>Adicionar à lista</button>
        </Modal>
      )}
    </div>
  );
}

function FluxoSemanalCard({ f, state }) {
  const semanas = f.fluxoSemanal.slice(0, 6);
  const atual = f.semanaAtual;
  const nomeRenda = f.proximaRendaSemanal?.nome;
  const diaLabel = f.proximaRendaSemanal ? WEEKDAYS[f.proximaRendaSemanal.diaSemana ?? 1] : null;

  return (
    <Card>
      <div className="card-head">
        <h3><CalendarClock size={16} style={{ marginRight: 6 }} />Fluxo semanal — Agenda × Dinheiro Livre</h3>
        <span className="muted-sm">{f.temRendaSemanal ? `próximo recebimento: ${nomeRenda} (${diaLabel})` : "orçamento suavizado a partir da renda mensal"}</span>
      </div>

      <div className={`semana-atual-banner ${atual.sobra < 0 ? "negativo" : ""}`}>
        <div className="semana-atual-top">
          <span className="muted-sm">Esta semana · {fmtFaixaSemana(atual)}</span>
          {atual.provisaoEventosSemana > 0 && <span className="pill" style={{ background: "rgba(244,169,59,0.16)", color: "#F4A93B" }}><CalendarClock size={11} style={{ marginRight: 4 }} />{f.fmt(atual.provisaoEventosSemana)} em eventos da agenda</span>}
        </div>
        <div className="semana-atual-valor mono">{atual.sobra >= 0 ? `Limite para gastar: ${f.fmt(atual.sobra)}` : `Compromissos superam o orçamento em ${f.fmt(Math.abs(atual.sobra))}`}</div>
        <div className="semana-atual-grid">
          <span className="muted-sm">orçamento da semana: <b className="mono positive">{f.fmt(atual.orcamentoSemanalBase)}</b></span>
          <span className="muted-sm">já gasto (Compras/Gastos): <b className="mono negative">{f.fmt(atual.gastosRealSemana ?? 0)}</b></span>
          <span className="muted-sm">guardar/proteger: <b className="mono">{f.fmt(atual.aporteSemanal + atual.reservaSemanal + atual.saldoMinimoSemanal)}</b></span>
          <span className="muted-sm">comprometido na Agenda: <b className="mono">{f.fmt(atual.provisaoEventosSemana)}</b></span>
        </div>
        {atual.saldoMinimoSemanal > 0 && <div className="semana-recebimento muted-sm">Inclui <b className="mono">{f.fmt(atual.saldoMinimoSemanal)}</b> reservados para reconstituir seu saldo mínimo de {f.fmt(f.saldoMinimoConta)}.</div>}
        {atual.recebimentoPrevisto > 0 && <div className="semana-recebimento muted-sm">Entra nesta semana: <b className="mono positive">{f.fmt(atual.recebimentoPrevisto)}</b> ({nomeRenda}, {diaLabel})</div>}
        {atual.eventosSemana.length > 0 && (
          <div className="semana-eventos">
            {atual.eventosSemana.map((e) => <span key={e.id} className="muted-sm">• {e.nome} ({f.fmt(e.valor)}, {parseDate(e.data).toLocaleDateString("pt-BR")})</span>)}
          </div>
        )}
      </div>

      <div className="semanas-strip">
        {semanas.map((s) => (
          <div key={s.indice} className={`semana-mini ${s.indice === 0 ? "atual" : ""}`}>
            <span className="muted-sm">{fmtFaixaSemana(s)}</span>
            <span className={`mono semana-mini-valor ${s.sobra < 0 ? "negative" : "positive"}`}>{s.sobra >= 0 ? "+" : ""}{f.fmt(s.sobra)}</span>
            {s.eventosSemana.length > 0 && <span className="semana-mini-evento" title={s.eventosSemana.map((e) => e.nome).join(", ")}><CalendarClock size={11} /> {s.eventosSemana.length}</span>}
          </div>
        ))}
      </div>
      <span className="muted-sm">"Esta semana" usa os gastos reais já lançados em Compras/Gastos; as próximas semanas usam a média mensal de gastos. Eventos futuros são somados exatamente na semana em que vencem, puxados diretamente da Agenda Financeira. O orçamento é a renda mensal de referência dividida por 4,345 semanas.</span>
    </Card>
  );
}

function VisaoMesCard({ f }) {
  const semSaldo = f.sobraParaGuardarMes < 0;
  return (
    <Card>
      <div className="card-head">
        <h3><ShoppingBag size={16} style={{ marginRight: 6 }} />Visão do mês: Compras/Gastos × Agenda Financeira</h3>
        <span className="muted-sm">{f.semanasRestantesMes} {f.semanasRestantesMes === 1 ? "semana restante" : "semanas restantes"} no mês</span>
      </div>
      <div className="mes-breakdown">
        <div className="mes-breakdown-row">
          <span>Renda de referência do mês</span>
          <span className="mono positive">{f.fmt(f.baseMensal)}</span>
        </div>
        <div className="mes-breakdown-row">
          <span>(−) Já gasto em Compras/Gastos</span>
          <span className="mono negative">{f.fmt(f.totalGastosMes)}</span>
        </div>
        <div className="mes-breakdown-row">
          <span>(−) Ainda previsto na Agenda Financeira ({f.eventosRestantesMes.length})</span>
          <span className="mono negative">{f.fmt(f.provisaoEventosMes)}</span>
        </div>
        <div className="mes-breakdown-row">
          <span>(−) Aporte + Reserva recomendados</span>
          <span className="mono negative">{f.fmt(f.aporteMensalRecomendado + f.contribReservaRecomendada)}</span>
        </div>
        {f.saldoMinimoConta > 0 && (
          <div className="mes-breakdown-row">
            <span>(−) Reconstituindo saldo mínimo ({f.fmt(f.saldoMinimoConta)})</span>
            <span className="mono negative">{f.fmt(f.contribSaldoMinimoRecomendada)}</span>
          </div>
        )}
        <div className="mes-breakdown-row total">
          <span>{semSaldo ? "Déficit no mês" : "Sobra para guardar este mês"}</span>
          <span className={`mono ${semSaldo ? "negative" : "positive"}`}>{f.fmt(f.sobraParaGuardarMes)}</span>
        </div>
      </div>
      <div className="limite-semanal-box">
        <span className="muted-sm">Limite recomendado para gastar por semana, no restante do mês{f.saldoMinimoConta > 0 ? " (já com seu saldo mínimo protegido)" : ""}</span>
        <span className="mono limite-semanal-valor">{f.fmt(f.limiteSemanalRecomendado)}</span>
      </div>
      {f.eventosRestantesMes.length > 0 && (
        <div className="semana-eventos" style={{ marginTop: 12 }}>
          {f.eventosRestantesMes.map((e) => <span key={e.id} className="muted-sm">• {e.nome} — {f.fmt(e.valor)} ({parseDate(e.data).toLocaleDateString("pt-BR")})</span>)}
        </div>
      )}
    </Card>
  );
}

function InvestimentosTab({ state, setState, f }) {
  const [aporteInput, setAporteInput] = useState("");
  const [reservaInput, setReservaInput] = useState("");
  const [simAporte, setSimAporte] = useState(0);
  const [simRentab, setSimRentab] = useState(state.config.rentabilidadeEsperada || 10);

  function addAporte() { if (!aporteInput) return; setState((s) => ({ ...s, investimentos: [{ id: uid(), data: new Date().toISOString().slice(0, 10), valor: Number(aporteInput) }, ...s.investimentos] })); setAporteInput(""); }
  function addReserva() { if (!reservaInput) return; setState((s) => ({ ...s, reservaAportes: [{ id: uid(), data: new Date().toISOString().slice(0, 10), valor: Number(reservaInput) }, ...s.reservaAportes] })); setReservaInput(""); }

  const aporteSimulado = f.aporteMensalRecomendado * (1 + simAporte / 100);
  const proj1 = f.projetar(1, simRentab / 100, aporteSimulado);
  const proj5 = f.projetar(5, simRentab / 100, aporteSimulado);
  const proj10 = f.projetar(10, simRentab / 100, aporteSimulado);

  return (
    <div className="tab-body">
      <div className="metas-grid">
        <Card className={f.colchaoFaltante > 0 && state.config.notificacoes.metas ? "priority-card" : ""}>
          <div className="card-head"><h3><Wallet size={16} style={{ marginRight: 6 }} />Saldo mínimo em conta</h3>{f.saldoMinimoConta > 0 && f.colchaoFaltante > 0 && state.config.notificacoes.metas && <span className="badge-warning">prioridade nº 1</span>}</div>
          {f.saldoMinimoConta > 0 ? (
            <>
              <div className="meta-big mono">{f.fmt(Math.max(f.saldoAtual, 0))}</div>
              <span className="muted-sm">mínimo desejado: {f.fmt(f.saldoMinimoConta)}</span>
              <ProgressBar value={f.progressoSaldoMinimo} color="#38BDF8" />
              <div className="meta-row-top" style={{ marginTop: 6 }}>
                <span className="muted-sm">{fmtPct(f.progressoSaldoMinimo)} garantido</span>
                {f.colchaoFaltante > 0 ? <span className="negative mono">falta {f.fmt(f.colchaoFaltante)}</span> : <span className="muted-sm positive">colchão protegido</span>}
              </div>
              {f.colchaoFaltante > 0 && (
                <div className="semana-hint">Reservando <b className="mono">{f.fmt(f.contribSaldoMinimoRecomendada)}</b>/mês (antes de qualquer sobra ir para a Lista de Desejos) até esse valor ficar garantido.</div>
              )}
            </>
          ) : (
            <div className="semana-hint">Você ainda não definiu um saldo mínimo a proteger. Configure em <b>Configurações → Metas financeiras</b> para que o sistema priorize sempre manter esse valor disponível antes de liberar dinheiro para a Lista de Desejos.</div>
          )}
        </Card>

        <Card className={!f.reservaCompleta && state.config.notificacoes.metas ? "priority-card" : ""}>
          <div className="card-head"><h3><ShieldCheck size={16} style={{ marginRight: 6 }} />Reserva de emergência</h3>{!f.reservaCompleta && state.config.notificacoes.metas && <span className="badge-warning">prioridade nº 2</span>}</div>
          <div className="meta-big mono">{f.fmt(f.reservaAtual)}</div>
          <span className="muted-sm">meta: {f.fmt(f.reservaMeta)} (renda mensal × {state.config.metas.reservaMultiplicador})</span>
          <ProgressBar value={f.progressoReserva} color="#F3665A" />
          <div className="meta-row-top" style={{ marginTop: 6 }}><span className="muted-sm">{fmtPct(f.progressoReserva)} concluído</span><span className="muted-sm">falta {f.fmt(f.faltaReserva)}</span></div>
          <div className="inline-form"><input type="number" placeholder="Adicionar à reserva" value={reservaInput} onChange={(e) => setReservaInput(e.target.value)} /><button className="primary-btn" onClick={addReserva}>Adicionar</button></div>
        </Card>

        <Card>
          <div className="card-head"><h3><TrendingUp size={16} style={{ marginRight: 6 }} />Aporte mensal recomendado</h3></div>
          <div className="meta-big mono">{f.fmt(f.aporteMensalRecomendado)}</div>
          <span className="muted-sm">renda mensal × {state.config.metas.aporteMensalPercentual}%</span>
          <ProgressBar value={f.progressoAporte} color="#FFC831" />
          <div className="meta-row-top" style={{ marginTop: 6 }}><span className="muted-sm">já investido: {f.fmt(f.aporteMesFeito)}</span><span className="muted-sm">falta {f.fmt(Math.max(f.aporteMensalRecomendado - f.aporteMesFeito, 0))}</span></div>
          <div className="inline-form"><input type="number" placeholder="Registrar aporte" value={aporteInput} onChange={(e) => setAporteInput(e.target.value)} /><button className="primary-btn" onClick={addAporte}>Investir</button></div>
        </Card>

        <Card>
          <div className="card-head"><h3><Target size={16} style={{ marginRight: 6 }} />Meta: viver de renda</h3></div>
          <div className="meta-big mono">{f.fmt(f.meta1ViverDeRenda)}</div>
          <span className="muted-sm">renda mensal × {state.config.metas.viverDeRendaMultiplicador}</span>
          <ProgressBar value={f.progressoMeta1} color="#16C98D" />
          <div className="meta-row-top" style={{ marginTop: 6 }}><span className="muted-sm">investido: {f.fmt(f.valorInvestido)}</span><span className="muted-sm">{fmtPct(f.progressoMeta1)} concluído</span></div>
        </Card>

        <Card>
          <div className="card-head"><h3><Sparkles size={16} style={{ marginRight: 6 }} />Dinheiro livre</h3></div>
          <div className="meta-big mono">{f.fmt(f.dinheiroLivre)}</div>
          <span className="muted-sm">renda mensal × {state.config.metas.dinheiroLivrePercentual}%</span>
          <ProgressBar value={f.dinheiroLivre > 0 ? f.gastoLivreUsado / f.dinheiroLivre : 0} color={f.dinheiroLivreUltrapassou > 0 ? "#F3665A" : "#F4A93B"} />
          <div className="meta-row-top" style={{ marginTop: 6 }}><span className="muted-sm">já gasto: {f.fmt(f.gastoLivreUsado)}</span>{f.dinheiroLivreUltrapassou > 0 ? <span className="negative mono">ultrapassou {f.fmt(f.dinheiroLivreUltrapassou)}</span> : <span className="muted-sm">restante: {f.fmt(f.dinheiroLivreRestante)}</span>}</div>
          <div className="semana-hint">{f.semanaAtual.sobra >= 0 ? <span>Nesta semana você pode gastar até <b className="mono">{f.fmt(f.semanaAtual.sobra)}</b>.</span> : <span className="negative">Nesta semana os compromissos superam a renda prevista em <b className="mono">{f.fmt(Math.abs(f.semanaAtual.sobra))}</b>.</span>}</div>
        </Card>
      </div>

      <VisaoMesCard f={f} />

      <FluxoSemanalCard f={f} state={state} />

      <Card>
        <div className="card-head"><h3><Settings size={16} style={{ marginRight: 6 }} />Simulador de cenários</h3></div>
        <div className="sim-row">
          <div className="sim-control"><span className="muted-sm">Aumentar aporte mensal em: <b>{simAporte}%</b></span><input type="range" min={-50} max={100} value={simAporte} onChange={(e) => setSimAporte(Number(e.target.value))} /></div>
          <div className="sim-control"><span className="muted-sm">Rentabilidade anual estimada: <b>{simRentab}%</b></span><input type="range" min={2} max={20} value={simRentab} onChange={(e) => setSimRentab(Number(e.target.value))} /></div>
        </div>
        <div className="proj-grid">
          <div className="proj-item"><span className="muted-sm">em 1 ano</span><span className="mono proj-value">{f.fmt(proj1)}</span></div>
          <div className="proj-item"><span className="muted-sm">em 5 anos</span><span className="mono proj-value">{f.fmt(proj5)}</span></div>
          <div className="proj-item"><span className="muted-sm">em 10 anos</span><span className="mono proj-value">{f.fmt(proj10)}</span></div>
        </div>
        <span className="muted-sm">Aporte simulado: {f.fmt(aporteSimulado)}/mês · projeção com juros compostos sobre o patrimônio atual ({f.fmt(f.patrimonioTotal)}).</span>
      </Card>
    </div>
  );
}

function AgendaTab({ state, setState, f }) {
  const [open, setOpen] = useState(false);
  function blank() { return { nome: "", data: new Date().toISOString().slice(0, 10), valor: "", categoria: "", prioridade: "Média", obs: "" }; }
  const [form, setForm] = useState(blank());
  function save() { if (!form.nome || !form.valor) return; setState((s) => ({ ...s, eventos: [{ id: uid(), ...form, valor: Number(form.valor) }, ...s.eventos] })); setForm(blank()); setOpen(false); }
  function remove(id) { setState((s) => ({ ...s, eventos: s.eventos.filter((e) => e.id !== id) })); }
  const ordenados = [...state.eventos].sort((a, b) => parseDate(a.data) - parseDate(b.data));

  return (
    <div className="tab-body">
      {state.config.notificacoes.eventos && (
        <Card className="hint-card"><Info size={16} /><span>Eventos nos próximos 60 dias reservam <b className="mono">{f.fmt(f.provisaoEventos)}</b>, o que já impacta seu saldo disponível e o Fluxo Semanal exibido na aba Investimentos.</span></Card>
      )}
      <Card>
        <div className="card-head"><h3>Agenda financeira</h3><button className="primary-btn" onClick={() => setOpen(true)}><Plus size={15} /> Novo evento</button></div>
        <div className="timeline">
          {ordenados.length === 0 && <EmptyState icon={CalendarClock} text="Nenhum evento cadastrado." />}
          {ordenados.map((e) => {
            const passado = parseDate(e.data) < today;
            return (
              <div className="timeline-item" key={e.id}>
                <div className={`timeline-dot ${passado ? "muted" : ""}`} />
                <div className="timeline-content">
                  <div className="timeline-title">{e.nome} <span className={`pill prio-${e.prioridade}`}>{e.prioridade}</span></div>
                  <div className="muted-sm">{parseDate(e.data).toLocaleDateString("pt-BR")} · {e.categoria} · <span className="mono">{f.fmt(e.valor)}</span></div>
                  {e.obs && <div className="muted-sm">{e.obs}</div>}
                </div>
                <button className="icon-btn" onClick={() => remove(e.id)}><Trash2 size={14} /></button>
              </div>
            );
          })}
        </div>
      </Card>

      {open && (
        <Modal title="Novo evento" onClose={() => setOpen(false)}>
          <Field label="Nome"><input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></Field>
          <Field label="Data"><input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></Field>
          <Field label="Valor previsto"><input type="number" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} /></Field>
          <Field label="Categoria"><input value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} /></Field>
          <Field label="Prioridade"><select value={form.prioridade} onChange={(e) => setForm({ ...form, prioridade: e.target.value })}>{PRIORIDADES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Observações"><input value={form.obs} onChange={(e) => setForm({ ...form, obs: e.target.value })} /></Field>
          <button className="primary-btn full" onClick={save}>Salvar evento</button>
        </Modal>
      )}
    </div>
  );
}

function IndicadoresTab({ f, state }) {
  const semDados = state.entradas.length === 0 && state.gastos.length === 0 && state.investimentos.length === 0;
  return (
    <div className="tab-body">
      {semDados && <Card className="hint-card"><Info size={16} /><span>Os indicadores serão calculados assim que você registrar entradas, gastos ou investimentos reais.</span></Card>}
      <div className="stats-row">
        <StatCard icon={PiggyBank} label="Taxa de poupança" value={fmtPct(f.taxaPoupanca)} tone="emerald" />
        <StatCard icon={TrendingUp} label="Taxa de investimento" value={fmtPct(f.taxaInvestimento)} tone="indigo" />
        <StatCard icon={Landmark} label="Patrimônio total" value={f.fmt(f.patrimonioTotal)} />
      </div>
      <Card>
        <div className="card-head"><h3>Entradas, gastos e saldo mensal</h3></div>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={f.serieMensal}>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis dataKey="mes" tick={{ fill: "var(--text-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis hide />
            <Tooltip content={<ChartTooltip fmt={f.fmt} />} />
            <Line type="monotone" dataKey="entradas" stroke="#16C98D" strokeWidth={2.5} dot={false} name="Entradas" />
            <Line type="monotone" dataKey="gastos" stroke="#F3665A" strokeWidth={2.5} dot={false} name="Gastos" />
            <Line type="monotone" dataKey="saldo" stroke="#F4A93B" strokeWidth={2} strokeDasharray="4 4" dot={false} name="Saldo" />
          </LineChart>
        </ResponsiveContainer>
      </Card>
      <div className="two-col">
        <Card>
          <div className="card-head"><h3>Percentual gasto por categoria</h3></div>
          {f.gastosPorCategoria.length === 0 ? <EmptyState icon={ShoppingBag} text="Sem gastos registrados este mês." /> : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={f.gastosPorCategoria} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid stroke="var(--grid)" horizontal={false} />
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="categoria" tick={{ fill: "var(--text-muted)", fontSize: 12 }} width={90} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip fmt={f.fmt} />} />
                <Bar dataKey="valor" radius={[0, 4, 4, 0]}>{f.gastosPorCategoria.map((entry, i) => <Cell key={i} fill={catColor(entry.categoria)} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
        <Card>
          <div className="card-head"><h3>Patrimônio projetado</h3></div>
          <div className="proj-grid vertical">
            <div className="proj-item"><span className="muted-sm">1 ano</span><span className="mono proj-value">{f.fmt(f.projetar(1))}</span></div>
            <div className="proj-item"><span className="muted-sm">5 anos</span><span className="mono proj-value">{f.fmt(f.projetar(5))}</span></div>
            <div className="proj-item"><span className="muted-sm">10 anos</span><span className="mono proj-value">{f.fmt(f.projetar(10))}</span></div>
          </div>
          <span className="muted-sm">considerando rentabilidade de {state.config.rentabilidadeEsperada}% a.a. e aporte recomendado atual.</span>
        </Card>
      </div>
    </div>
  );
}

function SegurancaCard({ cfg, setCfg }) {
  const auth = cfg.auth;
  const [nome, setNome] = useState(auth?.nome || "");
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [msg, setMsg] = useState(null); // { tipo: 'erro'|'ok', texto }
  const [salvando, setSalvando] = useState(false);

  async function salvarNome() { setCfg({ auth: { ...auth, nome: nome.trim() } }); }

  async function trocarSenha() {
    setMsg(null);
    if (!atual || !nova) { setMsg({ tipo: "erro", texto: "Preencha a senha atual e a nova senha." }); return; }
    if (nova.length < 4) { setMsg({ tipo: "erro", texto: "A nova senha precisa ter pelo menos 4 caracteres." }); return; }
    if (nova !== confirmar) { setMsg({ tipo: "erro", texto: "A confirmação não coincide com a nova senha." }); return; }
    setSalvando(true);
    const hashAtual = await hashSenha(atual, auth.salt);
    if (hashAtual !== auth.senhaHash) { setSalvando(false); setMsg({ tipo: "erro", texto: "Senha atual incorreta." }); return; }
    const novoSalt = gerarSalt();
    const novoHash = await hashSenha(nova, novoSalt);
    setCfg({ auth: { ...auth, salt: novoSalt, senhaHash: novoHash } });
    setSalvando(false);
    setAtual(""); setNova(""); setConfirmar("");
    setMsg({ tipo: "ok", texto: "Senha alterada com sucesso." });
  }

  return (
    <Card>
      <div className="card-head"><h3>Segurança e login</h3></div>
      <p className="muted-sm" style={{ marginBottom: 14 }}>
        Seus dados ficam salvos de forma privada, vinculados à sua conta. A senha abaixo é uma camada extra de
        privacidade local: ela é exigida toda vez que o Finance Control é aberto, e fica guardada apenas como hash
        (nunca em texto puro) — sem recuperação automática em caso de esquecimento.
      </p>
      <div className="metas-editor-grid">
        <Field label="Nome exibido no login">
          <div className="inline-form" style={{ marginTop: 0 }}>
            <input value={nome} onChange={(e) => setNome(e.target.value)} />
            <button className="ghost-btn" onClick={salvarNome}>Salvar</button>
          </div>
        </Field>
        <label className="checkbox-row" style={{ alignSelf: "end", marginBottom: 13 }}>
          <input type="checkbox" checked={auth?.enabled !== false} onChange={(e) => setCfg({ auth: { ...auth, enabled: e.target.checked } })} />
          Exigir senha toda vez que eu abrir o app
        </label>
      </div>

      <h4 style={{ marginTop: 10 }}>Alterar senha</h4>
      {msg && <div className={msg.tipo === "erro" ? "auth-error-inline" : "auth-ok-inline"}>{msg.texto}</div>}
      <div className="metas-editor-grid">
        <Field label="Senha atual"><input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} /></Field>
        <Field label="Nova senha"><input type="password" value={nova} onChange={(e) => setNova(e.target.value)} /></Field>
        <Field label="Confirmar nova senha"><input type="password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} /></Field>
      </div>
      <button className="ghost-btn" disabled={salvando} onClick={trocarSenha}>{salvando ? "Verificando..." : "Alterar senha"}</button>
    </Card>
  );
}

function ConfiguracoesTab({ state, setState, onExportJSON, onImportJSON, onExportCSV, onReset, storageTier }) {
  const cfg = state.config;
  function setCfg(patch) { setState((s) => ({ ...s, config: { ...s.config, ...patch } })); }
  const fileRef = useRef(null);

  return (
    <div className="tab-body">
      <Card>
        <div className="card-head"><h3>Perfil e moeda</h3></div>
        <div className="metas-editor-grid">
          <Field label="Moeda utilizada"><select value={cfg.moeda} onChange={(e) => setCfg({ moeda: e.target.value })}>{Object.entries(CURRENCY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
          <Field label="Perfil de investidor"><select value={cfg.perfilInvestidor} onChange={(e) => setCfg({ perfilInvestidor: e.target.value })}>{PERFIS_INVESTIDOR.map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="Rentabilidade média anual esperada (%)"><input type="number" value={cfg.rentabilidadeEsperada} onChange={(e) => setCfg({ rentabilidadeEsperada: Number(e.target.value) })} /></Field>
          <Field label="Tema visual"><select value={cfg.tema} onChange={(e) => setCfg({ tema: e.target.value })}><option value="dark">Escuro</option><option value="light">Claro</option></select></Field>
        </div>
      </Card>

      <SegurancaCard cfg={cfg} setCfg={setCfg} />

      <Card>
        <div className="card-head"><h3>Fontes de renda</h3></div>
        <RendaEditor rendas={cfg.rendas} onChange={(rendas) => setCfg({ rendas })} />
      </Card>

      <Card>
        <div className="card-head"><h3>Metas financeiras</h3></div>
        <MetasEditor metas={cfg.metas} onChange={(metas) => setCfg({ metas })} />
        <Field label="Saldo mínimo que você sempre quer manter na conta" hint="prioridade máxima: reconstituído antes de liberar dinheiro para a Lista de Desejos. 0 = sem trava.">
          <input type="number" value={cfg.saldoMinimoConta} onChange={(e) => setCfg({ saldoMinimoConta: Number(e.target.value) })} />
        </Field>
      </Card>

      <div className="two-col">
        <Card>
          <div className="card-head"><h3>Categorias de gastos</h3></div>
          <ChipPicker selected={cfg.categoriasGasto} suggestions={SUGESTOES_CAT_GASTO}
            onAdd={(c) => setCfg({ categoriasGasto: [...cfg.categoriasGasto, c] })}
            onRemove={(c) => setCfg({ categoriasGasto: cfg.categoriasGasto.filter((x) => x !== c) })} />
        </Card>
        <Card>
          <div className="card-head"><h3>Categorias de entradas</h3></div>
          <ChipPicker selected={cfg.categoriasEntrada} suggestions={SUGESTOES_CAT_ENTRADA}
            onAdd={(c) => setCfg({ categoriasEntrada: [...cfg.categoriasEntrada, c] })}
            onRemove={(c) => setCfg({ categoriasEntrada: cfg.categoriasEntrada.filter((x) => x !== c) })} />
        </Card>
      </div>

      <Card>
        <div className="card-head"><h3>Notificações no painel</h3></div>
        <label className="checkbox-row"><input type="checkbox" checked={cfg.notificacoes.metas} onChange={(e) => setCfg({ notificacoes: { ...cfg.notificacoes, metas: e.target.checked } })} /> Alertas de metas</label>
        <label className="checkbox-row"><input type="checkbox" checked={cfg.notificacoes.eventos} onChange={(e) => setCfg({ notificacoes: { ...cfg.notificacoes, eventos: e.target.checked } })} /> Alertas de eventos próximos</label>
        <label className="checkbox-row"><input type="checkbox" checked={cfg.notificacoes.orcamento} onChange={(e) => setCfg({ notificacoes: { ...cfg.notificacoes, orcamento: e.target.checked } })} /> Alertas de orçamento por categoria</label>
      </Card>

      <Card>
        <div className="card-head"><h3>Dados e backup</h3></div>
        <p className="muted-sm">
          {storageTier === "claude" && <>Seus dados estão sendo salvos na sua conta do Claude.ai (isso só funciona com o artifact <b>publicado</b> — despublicar apaga tudo sem aviso).</>}
          {storageTier === "local" && <>Este ambiente não tem a API de artifacts do Claude.ai, então seus dados estão sendo salvos no <b>armazenamento local deste navegador</b> (localStorage) — ficam só neste navegador/dispositivo e somem se você limpar os dados do site.</>}
          {storageTier === "memory" && <>Nenhum armazenamento persistente foi encontrado — os dados só existem <b>enquanto esta janela estiver aberta</b> e somem ao fechar ou recarregar.</>}
          {" "}Por isso, exporte um backup em JSON com frequência.
        </p>
        <p className="muted-sm" style={{ marginBottom: 14 }}>
          Último backup: {state.config.ultimoBackupJSON
            ? <b>{new Date(state.config.ultimoBackupJSON).toLocaleString("pt-BR")}</b>
            : <span className="negative">nunca exportado</span>}
        </p>
        <div className="data-actions">
          <button className="ghost-btn" onClick={onExportJSON}><Download size={14} /> Exportar backup (JSON)</button>
          <button className="ghost-btn" onClick={() => fileRef.current?.click()}><Upload size={14} /> Importar backup (JSON)</button>
          <input ref={fileRef} type="file" accept="application/json" style={{ display: "none" }} onChange={(e) => e.target.files[0] && onImportJSON(e.target.files[0])} />
          <button className="ghost-btn" onClick={onExportCSV}><Download size={14} /> Exportar lançamentos (CSV)</button>
          <ConfirmButton label={<><Trash2 size={14} /> Apagar todos os dados</>} confirmLabel="Clique novamente para confirmar" onConfirm={onReset} />
        </div>
      </Card>
    </div>
  );
}

/* -------------------------------- app shell -------------------------------- */

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "entradas", label: "Entradas", icon: ArrowDownCircle },
  { id: "gastos", label: "Compras / Gastos", icon: ShoppingBag },
  { id: "desejos", label: "Lista de Desejos", icon: Heart },
  { id: "investimentos", label: "Investimentos", icon: TrendingUp },
  { id: "agenda", label: "Agenda Financeira", icon: CalendarClock },
  { id: "indicadores", label: "Indicadores", icon: BarChart3 },
  { id: "config", label: "Configurações", icon: Settings },
];

export default function App() {
  const [state, setState] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [tab, setTab] = useState("dashboard");
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [backupDismissed, setBackupDismissed] = useState(false);
  const [storageTier, setStorageTier] = useState(null); // "claude" | "local" | "memory"
  const saveTimer = useRef(null);
  const stateRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loadedState = null;
      let tier = "memory";
      try {
        const res = await storageGet(STORAGE_KEY);
        tier = res.tier;
        if (res.value) loadedState = JSON.parse(res.value);
        if (!loadedState) {
          const legado = await storageGet(STORAGE_KEY_LEGACY);
          if (legado.value) loadedState = JSON.parse(legado.value);
        }
      } catch { /* dado corrompido ou inexistente — segue como usuário novo */ }
      if (!cancelled) {
        setState(loadedState || buildEmptyData());
        setStorageTier(tier);
        setLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { stateRef.current = state; }, [state]);

  async function persistirAgora() {
    if (!loaded || !stateRef.current) return;
    try {
      const tier = await storageSet(STORAGE_KEY, JSON.stringify(stateRef.current));
      setStorageTier(tier);
    } catch (e) { console.error("Falha ao salvar", e); }
  }

  useEffect(() => {
    if (!loaded || !state) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(persistirAgora, 500);
    return () => clearTimeout(saveTimer.current);
  }, [state, loaded]);

  // salva imediatamente (sem esperar o debounce) se a aba for fechada, recarregada ou for para
  // segundo plano — evita perder a última alteração quando o usuário fecha rápido demais
  useEffect(() => {
    function flush() { if (saveTimer.current) clearTimeout(saveTimer.current); persistirAgora(); }
    function onVisibility() { if (document.hidden) flush(); }
    window.addEventListener("beforeunload", flush);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loaded]);

  const f = useFinancials(state || buildEmptyData());

  if (!loaded || !state) {
    return (
      <div className="ci-loading">
        <style>{`.ci-loading{display:flex;align-items:center;justify-content:center;height:100vh;width:100%;background:#0A0A0A;color:#9A9A9A;gap:10px;font-family:Inter,sans-serif;font-size:13px}`}</style>
        <Loader2 size={16} className="spin" /> Carregando seus dados...
        <style>{`.spin{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  function resetTudo() {
    setState(buildEmptyData());
    setUnlocked(false);
    setTab("dashboard");
  }

  if (!state.config.auth || !state.config.auth.senhaHash) {
    return (
      <SetupAuth
        storageTier={storageTier}
        onImportRestore={importJSON}
        onCreated={(auth) => {
          setState((s) => ({ ...s, config: { ...s.config, auth } }));
          setUnlocked(true);
        }}
      />
    );
  }

  if (state.config.auth.enabled !== false && !unlocked) {
    return <LoginGate auth={state.config.auth} onUnlock={() => setUnlocked(true)} onForgotReset={resetTudo} />;
  }

  if (!state.config.onboardingCompleto) {
    return (
      <Onboarding
        initialConfig={state.config}
        onComplete={({ config, investimentosIniciais, reservaInicial }) => {
          setState((s) => ({
            ...s, config: { ...s.config, ...config },
            investimentos: [...investimentosIniciais.map((i) => ({ ...i })), ...s.investimentos],
            reservaAportes: [...reservaInicial.map((i) => ({ ...i })), ...s.reservaAportes],
          }));
        }}
      />
    );
  }

  function exportCSV() {
    const rows = [["tipo", "data", "descricao", "categoria", "valor"]];
    state.entradas.forEach((e) => rows.push(["entrada", e.data, e.origem, e.categoria, e.valor]));
    state.gastos.forEach((g) => rows.push(["gasto", g.data, g.descricao, g.categoria, -g.valor]));
    downloadBlob(rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv;charset=utf-8;", "finance-control.csv");
  }
  function exportJSON() {
    downloadBlob(JSON.stringify(state, null, 2), "application/json", "finance-control-backup.json");
    setState((s) => ({ ...s, config: { ...s.config, ultimoBackupJSON: new Date().toISOString() } }));
  }
  function downloadBlob(content, type, filename) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }
  function importJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (parsed && parsed.config) setState(parsed);
      } catch { /* arquivo inválido, ignorado silenciosamente */ }
    };
    reader.readAsText(file);
  }
  function resetAll() { setState(buildEmptyData()); setTab("dashboard"); }

  const temDados = state.entradas.length + state.gastos.length + state.desejos.length + state.investimentos.length + state.reservaAportes.length + state.eventos.length > 0;
  const diasDesdeBackup = state.config.ultimoBackupJSON ? Math.floor((Date.now() - new Date(state.config.ultimoBackupJSON).getTime()) / 86400000) : null;
  const precisaBackup = temDados && (diasDesdeBackup === null || diasDesdeBackup >= 7) && !backupDismissed;

  const theme = state.config.tema;
  const searchResults = (() => {
    if (!search.trim()) return [];
    const q = search.toLowerCase();
    const res = [];
    state.entradas.forEach((e) => e.origem?.toLowerCase().includes(q) && res.push({ tipo: "Entrada", label: e.origem, valor: e.valor }));
    state.gastos.forEach((g) => g.descricao?.toLowerCase().includes(q) && res.push({ tipo: "Gasto", label: g.descricao, valor: -g.valor }));
    state.desejos.forEach((d) => d.nome?.toLowerCase().includes(q) && res.push({ tipo: "Desejo", label: d.nome, valor: d.valor }));
    state.eventos.forEach((e) => e.nome?.toLowerCase().includes(q) && res.push({ tipo: "Evento", label: e.nome, valor: e.valor }));
    return res.slice(0, 8);
  })();

  return (
    <div className={`ci-root theme-${theme}`}>
      <style>{`
        @import url('${FONT_IMPORT_URL}');
        .ci-root { --bg:#0A0A0A; --surface:#131313; --surface-2:#1B1B1B; --border:rgba(255,255,255,0.09); --text:#FFFFFF; --text-muted:#9A9A9A; --track:rgba(255,255,255,0.09); --grid:rgba(255,255,255,0.07); --accent:#16C98D; --indigo:#6C6BFF; --amber:#F4A93B; --coral:#F3665A; --brand:#FFC831; --brand-ink:#171100; --radius:20px; font-family:'Inter',sans-serif; color:var(--text); background:var(--bg); min-height:100vh; display:flex; width:100%; }
        .ci-root.theme-light { --bg:#F5F6F9; --surface:#FFFFFF; --surface-2:#FFFFFF; --border:rgba(15,23,42,0.08); --text:#10131A; --text-muted:#656D7C; --track:rgba(15,23,42,0.07); --grid:rgba(15,23,42,0.06); }
        .ci-root * { box-sizing:border-box; }
        .mono { font-family:'JetBrains Mono',monospace; }
        .muted-sm { color:var(--text-muted); font-size:12.5px; }
        .positive { color:var(--accent); } .negative { color:var(--coral); }

        .sidebar { width:236px; flex-shrink:0; background:var(--surface); border-right:1px solid var(--border); padding:22px 14px; display:flex; flex-direction:column; gap:4px; position:sticky; top:0; height:100vh; overflow-y:auto; }
        .brand { display:flex; align-items:center; gap:10px; padding:0 10px 20px; }
        .logo-btn { background:none; border:none; padding:0; margin:0; cursor:pointer; display:flex; line-height:0; border-radius:50%; transition:transform .15s; }
        .logo-btn:hover { transform:scale(1.06); }
        .logo-btn:active { transform:scale(0.96); }
        .brand-mark { width:30px; height:30px; border-radius:9px; background:linear-gradient(135deg, var(--brand), #FFE499); flex-shrink:0; }
        .brand-text { font-family:'Sora',sans-serif; font-weight:700; font-size:15px; letter-spacing:-0.01em; }
        .nav-item { display:flex; align-items:center; gap:11px; padding:10px 12px; border-radius:12px; color:var(--text-muted); font-size:13.5px; font-weight:500; cursor:pointer; transition:all .15s; border:none; background:transparent; text-align:left; width:100%; position:relative; }
        .nav-item:hover { background:var(--surface-2); color:var(--text); }
        .nav-item.active { background:var(--surface-2); color:var(--text); box-shadow:inset 0 0 0 1px var(--border); }
        .nav-item.active::before { content:""; position:absolute; left:-14px; top:50%; transform:translateY(-50%); width:3px; height:18px; border-radius:3px; background:var(--brand); }
        .nav-item.active svg { color:var(--brand); }
        .sidebar-footer { margin-top:auto; display:flex; flex-direction:column; gap:6px; }
        .theme-toggle { display:flex; align-items:center; gap:8px; padding:9px 12px; border-radius:10px; background:var(--surface-2); border:1px solid var(--border); cursor:pointer; color:var(--text); font-size:12.5px; }
        .export-btn { display:flex; align-items:center; gap:8px; padding:9px 12px; border-radius:10px; background:transparent; border:1px dashed var(--border); cursor:pointer; color:var(--text-muted); font-size:12.5px; }

        .main-area { flex:1; min-width:0; }
        .topbar { position:sticky; top:0; z-index:5; display:flex; align-items:center; justify-content:space-between; padding:18px 28px; background:color-mix(in srgb, var(--bg) 80%, transparent); backdrop-filter:blur(14px); border-bottom:1px solid var(--border); }
        .topbar h1 { font-family:'Sora',sans-serif; font-size:19px; margin:0; }
        .topbar-sub { color:var(--text-muted); font-size:12.5px; margin-top:2px; }
        .global-search { position:relative; }
        .global-search-box { display:flex; align-items:center; gap:8px; background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:8px 12px; width:260px; color:var(--text-muted); }
        .global-search-box input { background:transparent; border:none; outline:none; color:var(--text); font-size:13px; width:100%; }
        .search-dropdown { position:absolute; top:42px; right:0; width:300px; background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:8px; box-shadow:0 12px 30px rgba(0,0,0,0.35); z-index:20; }
        .search-result { display:flex; justify-content:space-between; padding:8px 10px; border-radius:8px; font-size:13px; }
        .search-result:hover { background:var(--surface-2); }
        .content { padding:24px 28px 60px; }

        .ci-card { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius); padding:18px; box-shadow:0 1px 2px rgba(0,0,0,0.04); }
        .card-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:14px; gap:10px; flex-wrap:wrap; }
        .card-head h3 { font-family:'Sora',sans-serif; font-size:14.5px; font-weight:600; margin:0; display:flex; align-items:center; }
        .grid-dashboard { display:grid; grid-template-columns:repeat(4,1fr); gap:16px; }
        .stats-row { grid-column:span 4; display:grid; grid-template-columns:repeat(6,1fr); gap:14px; }
        .tab-body .stats-row { grid-template-columns:repeat(3,1fr); }
        .span-2 { grid-column:span 2; } .span-4 { grid-column:span 4; }
        .two-col { display:grid; grid-template-columns:1fr 1fr; gap:16px; }

        .stat-card { display:flex; flex-direction:column; gap:6px; }
        .stat-top { display:flex; align-items:center; justify-content:space-between; }
        .icon-badge { width:30px; height:30px; border-radius:9px; display:flex; align-items:center; justify-content:center; background:rgba(255,200,49,0.14); color:var(--brand); }
        .icon-badge.tone-emerald { background:rgba(22,201,141,0.14); color:var(--accent); }
        .icon-badge.tone-indigo { background:rgba(108,107,255,0.14); color:var(--indigo); }
        .icon-badge.tone-amber { background:rgba(244,169,59,0.14); color:var(--amber); }
        .icon-badge.tone-coral { background:rgba(243,102,90,0.14); color:var(--coral); }
        .stat-value { font-size:20px; font-weight:600; }
        .stat-label { color:var(--text-muted); font-size:12.5px; }
        .stat-sub { font-size:11.5px; color:var(--text-muted); }

        .rings-card .rings-row { display:flex; align-items:center; gap:28px; flex-wrap:wrap; }
        .rings-legend { display:flex; flex-direction:column; gap:10px; font-size:13px; }
        .legend-row { display:flex; align-items:center; gap:8px; }
        .dot { width:8px; height:8px; border-radius:50%; display:inline-block; }

        .meta-row { padding:10px 0; border-bottom:1px solid var(--border); }
        .meta-row:last-child { border-bottom:none; }
        .meta-row-top { display:flex; justify-content:space-between; font-size:13px; margin-bottom:6px; }

        .timeline-item { display:flex; gap:12px; padding:10px 0; align-items:flex-start; }
        .timeline-dot { width:8px; height:8px; border-radius:50%; background:var(--accent); margin-top:5px; flex-shrink:0; }
        .timeline-dot.muted { background:var(--text-muted); }
        .timeline-title { font-size:13.5px; font-weight:500; display:flex; gap:8px; align-items:center; }
        .timeline { display:flex; flex-direction:column; }

        .wish-mini-row { display:grid; grid-template-columns:repeat(3,1fr); gap:14px; }
        .wish-mini { display:flex; flex-direction:column; gap:6px; padding:12px; background:var(--surface-2); border-radius:12px; border:1px solid var(--border); }
        .wish-mini-top { display:flex; justify-content:space-between; font-size:13px; font-weight:500; }

        .link-btn { background:none; border:none; color:var(--text-muted); font-size:12px; display:flex; align-items:center; gap:2px; cursor:pointer; }
        .link-btn:hover { color:var(--brand); }

        .primary-btn { display:flex; align-items:center; gap:6px; background:var(--brand); color:var(--brand-ink); border:none; padding:10px 16px; border-radius:999px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap; transition:filter .15s, transform .1s; }
        .primary-btn.full { width:100%; justify-content:center; margin-top:6px; }
        .primary-btn:hover { filter:brightness(1.08); }
        .primary-btn:active { transform:scale(0.98); }
        .ghost-btn { display:flex; align-items:center; gap:8px; background:var(--surface-2); border:1px solid var(--border); color:var(--text); padding:9px 14px; border-radius:999px; font-size:12.5px; cursor:pointer; }
        .ghost-btn:hover { border-color: var(--brand); color:var(--brand); }
        .danger-btn { display:flex; align-items:center; gap:8px; background:transparent; border:1px solid var(--coral); color:var(--coral); padding:9px 14px; border-radius:999px; font-size:12.5px; cursor:pointer; }
        .danger-btn.armed { background:var(--coral); color:#fff; }
        .icon-btn { background:none; border:none; color:var(--text-muted); cursor:pointer; padding:6px; border-radius:8px; display:flex; }
        .icon-btn:hover { background:var(--track); color:var(--text); }
        .data-actions { display:flex; gap:10px; flex-wrap:wrap; }

        .table { display:flex; flex-direction:column; }
        .table-head, .table-row { display:grid; grid-template-columns:90px 2fr 1fr 1fr 110px 32px; gap:10px; align-items:center; padding:10px 4px; font-size:13px; }
        .table-head { color:var(--text-muted); font-size:11.5px; text-transform:uppercase; letter-spacing:0.04em; border-bottom:1px solid var(--border); }
        .table-row { border-bottom:1px solid var(--border); }
        .table-row:last-child { border-bottom:none; }
        .pill { display:inline-block; padding:3px 9px; border-radius:20px; background:var(--track); font-size:11.5px; }
        .pill.prio-Alta { background:rgba(243,102,90,0.16); color:var(--coral); }
        .pill.prio-Média { background:rgba(244,169,59,0.16); color:var(--amber); }
        .pill.prio-Baixa { background:rgba(22,201,141,0.16); color:var(--accent); }

        .filters-row { display:flex; gap:10px; margin-bottom:10px; flex-wrap:wrap; }
        .search-box { display:flex; align-items:center; gap:8px; background:var(--surface-2); border:1px solid var(--border); border-radius:10px; padding:8px 12px; flex:1; color:var(--text-muted); min-width:180px; }
        .search-box input { background:transparent; border:none; outline:none; color:var(--text); font-size:13px; width:100%; }
        select, input[type=date], input[type=number], input[type=text], input:not([type]) { background:var(--surface-2); border:1px solid var(--border); border-radius:10px; padding:8px 10px; color:var(--text); font-size:13px; outline:none; transition:border-color .15s; }
        select:focus, input:focus { border-color:var(--brand); }

        .wish-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; }
        .wish-card { display:flex; flex-direction:column; gap:8px; }
        .wish-card-top { display:flex; justify-content:space-between; align-items:flex-start; gap:6px; }
        .wish-name { font-weight:600; font-size:14.5px; margin-bottom:4px; }
        .wish-value { font-size:19px; font-weight:600; }
        .wish-meta { display:flex; justify-content:space-between; }
        .wish-prediction { font-size:12.5px; padding:8px 10px; background:var(--surface-2); border-radius:9px; }
        .predict-ok { color:var(--accent); display:flex; align-items:center; gap:6px; font-weight:600; }
        .wish-suggestion { font-size:12px; color:var(--brand); display:flex; align-items:center; gap:6px; }
        .wish-alert { font-size:12px; color:var(--coral); display:flex; align-items:center; gap:6px; }
        .wish-obs { font-style:italic; }

        .hint-card { display:flex; align-items:center; gap:10px; font-size:13px; color:var(--text-muted); background:var(--surface-2); }
        .backup-reminder { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; background:rgba(255,200,49,0.08); border:1px solid rgba(255,200,49,0.3); border-radius:14px; padding:14px 18px; margin-bottom:16px; }
        .backup-reminder-text { display:flex; align-items:center; gap:10px; font-size:13px; color:var(--text); max-width:640px; }
        .backup-reminder-actions { display:flex; gap:8px; flex-shrink:0; }
        .auth-error-inline { background:rgba(243,102,90,0.12); border:1px solid rgba(243,102,90,0.35); color:var(--coral); font-size:12.5px; padding:8px 12px; border-radius:9px; margin-bottom:10px; }
        .auth-ok-inline { background:rgba(22,201,141,0.12); border:1px solid rgba(22,201,141,0.35); color:var(--accent); font-size:12.5px; padding:8px 12px; border-radius:9px; margin-bottom:10px; }

        .metas-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:16px; }
        .semana-hint { margin-top:10px; font-size:12.5px; color:var(--text-muted); background:var(--surface-2); border-radius:9px; padding:8px 10px; }
        .semana-recebimento { margin-top:8px; }
        .mes-breakdown { display:flex; flex-direction:column; gap:2px; margin-bottom:14px; }
        .mes-breakdown-row { display:flex; justify-content:space-between; padding:9px 2px; border-bottom:1px solid var(--border); font-size:13px; }
        .mes-breakdown-row.total { border-bottom:none; padding-top:12px; font-weight:700; font-size:14px; }
        .limite-semanal-box { display:flex; flex-direction:column; gap:4px; background:rgba(255,200,49,0.10); border:1px solid rgba(255,200,49,0.35); border-radius:12px; padding:14px 16px; }
        .limite-semanal-valor { font-size:22px; font-weight:700; color:var(--brand); }
        .semana-atual-banner { background:var(--surface-2); border:1px solid var(--border); border-radius:14px; padding:14px 16px; margin-bottom:16px; }
        .semana-atual-banner.negativo { box-shadow:inset 0 0 0 1px var(--coral); }
        .semana-atual-top { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px; }
        .semana-atual-valor { font-size:19px; font-weight:700; margin-bottom:10px; }
        .semana-atual-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:8px 12px; }
        .semana-eventos { display:flex; flex-direction:column; gap:3px; margin-top:10px; padding-top:10px; border-top:1px dashed var(--border); }
        .semanas-strip { display:grid; grid-template-columns:repeat(6,1fr); gap:8px; margin-bottom:10px; }
        .semana-mini { display:flex; flex-direction:column; gap:4px; background:var(--surface-2); border:1px solid var(--border); border-radius:10px; padding:9px 8px; align-items:center; text-align:center; }
        .semana-mini.atual { border-color:var(--brand); }
        .semana-mini-valor { font-size:12.5px; font-weight:600; }
        .semana-mini-evento { display:flex; align-items:center; gap:3px; font-size:10.5px; color:var(--amber); }
        .metas-editor-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:4px 14px; }
        .priority-card { box-shadow:0 0 0 1.5px var(--coral); }
        .badge-warning { font-size:10.5px; background:rgba(243,102,90,0.16); color:var(--coral); padding:3px 9px; border-radius:20px; font-weight:600; }
        .meta-big { font-size:24px; font-weight:700; margin:4px 0 2px; }
        .inline-form { display:flex; gap:8px; margin-top:12px; }
        .inline-form input { flex:1; }

        .sim-row { display:grid; grid-template-columns:1fr 1fr; gap:20px; margin-bottom:16px; }
        .sim-control { display:flex; flex-direction:column; gap:8px; }
        .sim-control input[type=range] { accent-color:var(--brand); }
        .proj-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin:10px 0; }
        .proj-grid.vertical { grid-template-columns:1fr; }
        .proj-item { background:var(--surface-2); border-radius:12px; padding:12px 14px; display:flex; flex-direction:column; gap:4px; }
        .proj-value { font-size:17px; font-weight:600; }

        .modal-backdrop { position:fixed; inset:0; background:rgba(0,0,0,0.5); backdrop-filter:blur(3px); display:flex; align-items:center; justify-content:center; z-index:50; }
        .modal-panel { background:var(--surface); border:1px solid var(--border); border-radius:18px; width:380px; max-height:86vh; overflow-y:auto; padding:18px 20px 22px; }
        .modal-panel.wide { width:560px; }
        .modal-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; }
        .modal-head h3 { font-family:'Sora',sans-serif; font-size:15px; margin:0; }
        .field { display:flex; flex-direction:column; gap:5px; font-size:12.5px; color:var(--text-muted); margin-bottom:11px; }
        .field input, .field select { width:100%; }
        .field-hint { font-size:11px; opacity:0.7; }
        .checkbox-row { display:flex; align-items:center; gap:8px; font-size:13px; margin-bottom:11px; }

        .empty-state { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; padding:34px 10px; color:var(--text-muted); font-size:13px; text-align:center; }

        .chart-tip { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:8px 12px; font-size:12px; box-shadow:0 8px 20px rgba(0,0,0,0.25); }
        .chart-tip-label { font-weight:600; margin-bottom:4px; }
        .chart-tip-row { display:flex; align-items:center; gap:6px; }

        .renda-row { display:flex; gap:8px; align-items:center; padding:8px 0; border-bottom:1px solid var(--border); flex-wrap:wrap; }
        .renda-row input, .renda-row select { flex:1; min-width:90px; }
        .renda-row.renda-add { border-bottom:none; padding-top:10px; }
        .mini-toggle { display:flex; align-items:center; gap:5px; font-size:11.5px; color:var(--text-muted); white-space:nowrap; }

        .chip-picker { display:flex; flex-direction:column; gap:10px; }
        .chip-row { display:flex; gap:8px; flex-wrap:wrap; }
        .chip { border:1px dashed var(--border); background:var(--surface-2); color:var(--text-muted); padding:6px 12px; border-radius:20px; font-size:12.5px; cursor:pointer; display:flex; align-items:center; gap:6px; }
        .chip-selected { border-style:solid; color:var(--text); background:var(--surface-2); }

        @media (max-width:1100px) {
          .grid-dashboard, .stats-row, .metas-grid, .wish-grid, .two-col, .sim-row, .wish-mini-row, .metas-editor-grid { grid-template-columns:repeat(2,1fr) !important; }
          .span-2, .span-4 { grid-column:span 2; }
          .semanas-strip { grid-template-columns:repeat(3,1fr) !important; }
          .semana-atual-grid { grid-template-columns:repeat(2,1fr) !important; }
        }
      `}</style>

      <aside className="sidebar">
        <div className="brand"><LogoInicio size={30} onIrParaDashboard={() => setTab("dashboard")} /><div className="brand-text">Finance<br />Control</div></div>
        {TABS.map((t) => (
          <button key={t.id} className={`nav-item ${tab === t.id ? "active" : ""}`} onClick={() => setTab(t.id)}><t.icon size={17} strokeWidth={2} /> {t.label}</button>
        ))}
        <div className="sidebar-footer">
          <button className="export-btn" onClick={exportCSV}><Download size={14} /> Exportar CSV</button>
          <button className="theme-toggle" onClick={() => setState((s) => ({ ...s, config: { ...s.config, tema: s.config.tema === "dark" ? "light" : "dark" } }))}>
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />} Tema {theme === "dark" ? "claro" : "escuro"}
          </button>
          <button className="export-btn" onClick={() => setUnlocked(false)}><LogOut size={14} /> Sair</button>
        </div>
      </aside>

      <div className="main-area">
        <div className="topbar">
          <div><h1>{TABS.find((t) => t.id === tab)?.label}</h1><div className="topbar-sub">{monthLabelLong(today)}</div></div>
          <div className="global-search">
            <div className="global-search-box"><Search size={14} /><input placeholder="Buscar em tudo..." value={search} onChange={(e) => setSearch(e.target.value)} onFocus={() => setShowSearch(true)} onBlur={() => setTimeout(() => setShowSearch(false), 150)} /></div>
            {showSearch && search.trim() && (
              <div className="search-dropdown">
                {searchResults.length === 0 && <div className="search-result muted-sm">Nenhum resultado.</div>}
                {searchResults.map((r, i) => <div className="search-result" key={i}><span>{r.label} <span className="muted-sm">· {r.tipo}</span></span><span className={`mono ${r.valor >= 0 ? "positive" : "negative"}`}>{f.fmt(r.valor)}</span></div>)}
              </div>
            )}
          </div>
        </div>
        <div className="content">
          {precisaBackup && (
            <div className="backup-reminder">
              <div className="backup-reminder-text">
                <Download size={15} style={{ flexShrink: 0 }} />
                <span>
                  {diasDesdeBackup === null ? "Você ainda não fez nenhum backup dos seus dados." : `Já se passaram ${diasDesdeBackup} dias desde o seu último backup.`}{" "}
                  Como os dados dependem do artifact estar publicado, exporte um backup em JSON de vez em quando por segurança.
                </span>
              </div>
              <div className="backup-reminder-actions">
                <button className="primary-btn" onClick={exportJSON}><Download size={14} /> Exportar agora</button>
                <button className="ghost-btn" onClick={() => setBackupDismissed(true)}>Lembrar depois</button>
              </div>
            </div>
          )}
          {tab === "dashboard" && <DashboardTab f={f} state={state} setTab={setTab} />}
          {tab === "entradas" && <EntradasTab state={state} setState={setState} f={f} />}
          {tab === "gastos" && <GastosTab state={state} setState={setState} f={f} />}
          {tab === "desejos" && <DesejosTab state={state} setState={setState} f={f} />}
          {tab === "investimentos" && <InvestimentosTab state={state} setState={setState} f={f} />}
          {tab === "agenda" && <AgendaTab state={state} setState={setState} f={f} />}
          {tab === "indicadores" && <IndicadoresTab f={f} state={state} />}
          {tab === "config" && <ConfiguracoesTab state={state} setState={setState} onExportJSON={exportJSON} onImportJSON={importJSON} onExportCSV={exportCSV} onReset={resetAll} storageTier={storageTier} />}
        </div>
      </div>
    </div>
  );
}
