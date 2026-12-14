// Apuração: transforma fechamentos enviados em litros, valores, formas de pagamento e diferenças.
// Usada no resumo de cada fechamento, na lista e no painel do mês.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export type FechamentoCompleto = {
  id: string;
  data: string;
  turno: number;
  status: string;
  leituras_encerrante: Row[];
  vendas_combustivel: Row[];
  relatorios_venda: Row[];
  cupons_caixa: Row[];
};

export const SELECT_APURACAO =
  "id,data,turno,status,funcionaria_id,confirmou_leituras,leituras_encerrante(bico_id,leitura_final,leitura_anterior,afericao_litros),vendas_combustivel(sistema,combustivel_id,litros,valor),relatorios_venda(sistema,abrangencia,total_geral),cupons_caixa(*)";

type Cad = { combustiveis: { id: string; nome: string; sigla: string }[]; bicos: { id: string; combustivel_id: string; tanque_id: string | null }[] };

export type LinhaCombustivel = {
  id: string;
  nome: string;
  bombas: number | null;   // litros que saíram das bombas (encerrantes)
  sistema: number;         // litros lançados nos sistemas (posto + conveniência)
  valor: number;           // R$ vendido de combustível
  diferenca: number | null; // sistema − bombas: negativo = faltou no sistema, positivo = sobrou
};

export type Formas = { dinheiro: number; pix: number; credito: number; debito: number; vale: number; crediario: number; total: number };

export type Apuracao = {
  combustiveis: LinhaCombustivel[];
  litrosBombas: number;
  litrosSistema: number;
  valorCombustivel: number;
  faturamento: { posto: number; conveniencia: number; total: number };
  formas: Formas;
  qtdFechamentos: number;
  semLeituraAnterior: boolean;
};

const n = (v: unknown) => (v == null || v === "" ? 0 : Number(v));

/**
 * Litros e valores efetivos de cada fechamento. Quando o relatório foi tirado "do dia inteiro",
 * desconta o que os turnos anteriores do mesmo dia já lançaram.
 */
function efetivos(fechs: FechamentoCompleto[]) {
  const ordenados = [...fechs].sort((a, b) => (a.data === b.data ? a.turno - b.turno : a.data < b.data ? -1 : 1));
  const acumulado = new Map<string, { litros: number; valor: number }>(); // data|sistema|comb
  const resultado = new Map<string, Map<string, { litros: number; valor: number }>>();
  for (const f of ordenados) {
    const m = new Map<string, { litros: number; valor: number }>();
    for (const v of f.vendas_combustivel) {
      const dia = f.relatorios_venda.find((r) => r.sistema === v.sistema)?.abrangencia === "dia";
      const chaveDia = `${f.data}|${v.sistema}|${v.combustivel_id}`;
      const ac = acumulado.get(chaveDia) ?? { litros: 0, valor: 0 };
      const ef = { litros: n(v.litros) - (dia ? ac.litros : 0), valor: n(v.valor) - (dia ? ac.valor : 0) };
      acumulado.set(chaveDia, { litros: ac.litros + ef.litros, valor: ac.valor + ef.valor });
      m.set(`${v.sistema}|${v.combustivel_id}`, ef);
    }
    resultado.set(f.id, m);
  }
  return resultado;
}

function vazia(cad: Cad): Apuracao {
  return {
    combustiveis: cad.combustiveis.map((c) => ({ id: c.id, nome: c.nome, bombas: 0, sistema: 0, valor: 0, diferenca: 0 })),
    litrosBombas: 0, litrosSistema: 0, valorCombustivel: 0,
    faturamento: { posto: 0, conveniencia: 0, total: 0 },
    formas: { dinheiro: 0, pix: 0, credito: 0, debito: 0, vale: 0, crediario: 0, total: 0 },
    qtdFechamentos: 0, semLeituraAnterior: false,
  };
}

function apurarUm(f: FechamentoCompleto, ef: Map<string, { litros: number; valor: number }>, cad: Cad): Apuracao {
  const a = vazia(cad);
  a.qtdFechamentos = 1;
  a.combustiveis = cad.combustiveis.map((c) => {
    let bombas: number | null = 0;
    for (const b of cad.bicos.filter((x) => x.combustivel_id === c.id)) {
      const l = f.leituras_encerrante.find((x) => x.bico_id === b.id);
      if (!l || l.leitura_final == null || l.leitura_anterior == null) { bombas = null; break; }
      bombas += n(l.leitura_final) - n(l.leitura_anterior) - n(l.afericao_litros);
    }
    if (bombas === null) a.semLeituraAnterior = true;
    const sistema = (ef.get(`posto|${c.id}`)?.litros ?? 0) + (ef.get(`conveniencia|${c.id}`)?.litros ?? 0);
    const valor = (ef.get(`posto|${c.id}`)?.valor ?? 0) + (ef.get(`conveniencia|${c.id}`)?.valor ?? 0);
    return { id: c.id, nome: c.nome, bombas, sistema, valor, diferenca: bombas === null ? null : sistema - bombas };
  });
  a.litrosBombas = a.combustiveis.reduce((s, c) => s + (c.bombas ?? 0), 0);
  a.litrosSistema = a.combustiveis.reduce((s, c) => s + c.sistema, 0);
  a.valorCombustivel = a.combustiveis.reduce((s, c) => s + c.valor, 0);
  for (const cp of f.cupons_caixa) {
    const sis = cp.sistema as "posto" | "conveniencia";
    a.faturamento[sis] += n(cp.total_vendas);
    a.formas.dinheiro += n(cp.a_vista);
    a.formas.pix += n(cp.deposito_pix);
    a.formas.credito += n(cp.cartao_credito);
    a.formas.debito += n(cp.cartao_debito);
    a.formas.vale += n(cp.vale_alimentacao);
    a.formas.crediario += n(cp.vendas_titulo) + n(cp.titulo_manual);
  }
  a.faturamento.total = a.faturamento.posto + a.faturamento.conveniencia;
  const fm = a.formas;
  fm.total = fm.dinheiro + fm.pix + fm.credito + fm.debito + fm.vale + fm.crediario;
  return a;
}

/** Apuração de cada fechamento (o conjunto deve incluir os turnos anteriores do mesmo dia). */
export function apurarCada(fechs: FechamentoCompleto[], cad: Cad): Map<string, Apuracao> {
  const ef = efetivos(fechs);
  return new Map(fechs.map((f) => [f.id, apurarUm(f, ef.get(f.id)!, cad)]));
}

export function somar(lista: Apuracao[], cad: Cad): Apuracao {
  const t = vazia(cad);
  for (const a of lista) {
    t.qtdFechamentos += a.qtdFechamentos;
    t.semLeituraAnterior ||= a.semLeituraAnterior;
    for (const c of t.combustiveis) {
      const x = a.combustiveis.find((y) => y.id === c.id);
      if (!x) continue;
      c.bombas = (c.bombas ?? 0) + (x.bombas ?? 0);
      c.sistema += x.sistema;
      c.valor += x.valor;
      c.diferenca = (c.diferenca ?? 0) + (x.diferenca ?? 0);
    }
    t.litrosBombas += a.litrosBombas;
    t.litrosSistema += a.litrosSistema;
    t.valorCombustivel += a.valorCombustivel;
    t.faturamento.posto += a.faturamento.posto;
    t.faturamento.conveniencia += a.faturamento.conveniencia;
    t.faturamento.total += a.faturamento.total;
    for (const k of Object.keys(t.formas) as (keyof Formas)[]) t.formas[k] += a.formas[k];
  }
  return t;
}

/** Texto curto: "faltou 5,0 L" / "sobrou 9,0 L" / "bateu". */
export function textoDiferenca(d: number | null, tolerancia: number) {
  if (d === null) return { txt: "sem leitura anterior", cor: "text-zinc-500", alerta: false };
  const abs = Math.abs(d).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (Math.abs(d) <= tolerancia) return { txt: "bateu", cor: "text-emerald-700", alerta: false };
  return d < 0
    ? { txt: `faltou ${abs} L`, cor: "text-rose-700", alerta: true }
    : { txt: `sobrou ${abs} L`, cor: "text-amber-700", alerta: true };
}
