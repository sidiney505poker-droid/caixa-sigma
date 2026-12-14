// Estado do passo a passo (tudo como texto, do jeito que a funcionária digita),
// conversão para as linhas do banco, pendências e conferência de litros na hora.
import { lerNumero, paraCampo } from "./numeros";
import { CAMPOS_CUPOM, SISTEMAS, type CampoCupom, type Sistema } from "./tipos";
import type { DadosFechamento } from "./carregarFechamento";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export type Estado = {
  encerrantes: Record<string, { leitura: string; afericao: string; foto: string | null }>;
  relatorios: Record<Sistema, { abrangencia: "turno" | "dia"; total: string; foto: string | null }>;
  vendas: Record<string, { litros: string; valor: string }>; // chave: sistema:combustivel_id
  cupons: Record<Sistema, Record<CampoCupom, string> & { foto: string | null }>;
  maqs: Record<string, { de: string; ate: string; foto: string | null; valores: Record<string, string> }>;
  contagens: Record<Sistema, { dinheiro: string; cheques: string; cofre: string; troco: string }>;
  pix: { valor: string; horario: string; foto: string | null }[];
  saidas: { sistema: Sistema; valor: string; motivo: string; foto: string | null }[];
  recebimentos: { sistema: Sistema; cliente: string; valor: string; forma: "dinheiro" | "cheque" | "pix" }[];
  observacao: string;
  confirmouLeituras: boolean;
};

const paraDataHora = (v: string | null | undefined) => (v ? String(v).slice(0, 16) : "");

export function estadoInicial(d: DadosFechamento): Estado {
  const { cad, linhas, fechamento } = d;
  const e: Estado = {
    encerrantes: {}, vendas: {}, maqs: {},
    relatorios: {} as Estado["relatorios"], cupons: {} as Estado["cupons"], contagens: {} as Estado["contagens"],
    pix: linhas.pix.map((p: Row) => ({ valor: paraCampo(p.valor), horario: p.horario?.slice(0, 5) ?? "", foto: p.comprovante_path })),
    saidas: linhas.saidas.map((s: Row) => ({ sistema: s.sistema, valor: paraCampo(s.valor), motivo: s.motivo, foto: s.comprovante_path })),
    recebimentos: linhas.recebimentos.map((r: Row) => ({ sistema: r.sistema, cliente: r.cliente_nome, valor: paraCampo(r.valor), forma: r.forma })),
    observacao: fechamento.observacao ?? "",
    confirmouLeituras: fechamento.confirmou_leituras,
  };
  for (const b of cad.bicos) {
    const l = linhas.encerrantes.find((x: Row) => x.bico_id === b.id);
    e.encerrantes[b.id] = { leitura: paraCampo(l?.leitura_final, 3), afericao: paraCampo(l?.afericao_litros || null, 3), foto: l?.foto_path ?? null };
  }
  for (const s of SISTEMAS) {
    const r = linhas.relatorios.find((x: Row) => x.sistema === s);
    e.relatorios[s] = { abrangencia: r?.abrangencia ?? "turno", total: paraCampo(r?.total_geral), foto: r?.foto_path ?? null };
    for (const c of cad.combustiveis) {
      const v = linhas.vendas.find((x: Row) => x.sistema === s && x.combustivel_id === c.id);
      e.vendas[`${s}:${c.id}`] = { litros: paraCampo(v?.litros, 3), valor: paraCampo(v?.valor) };
    }
    const cp = linhas.cupons.find((x: Row) => x.sistema === s);
    const cupom = { foto: cp?.foto_path ?? null } as Estado["cupons"][Sistema];
    for (const [k] of CAMPOS_CUPOM) cupom[k] = paraCampo(cp?.[k]);
    e.cupons[s] = cupom;
    const ct = linhas.contagens.find((x: Row) => x.sistema === s);
    e.contagens[s] = { dinheiro: paraCampo(ct?.dinheiro_contado), cheques: paraCampo(ct?.cheques_contados || null), cofre: paraCampo(ct?.envelope_cofre), troco: paraCampo(ct?.troco_deixado) };
  }
  for (const m of cad.maquininhas) {
    const r = linhas.relMaq.find((x: Row) => x.maquininha_id === m.id);
    const valores: Record<string, string> = {};
    for (const f of m.formas) valores[f] = paraCampo(linhas.leitMaq.find((x: Row) => x.maquininha_id === m.id && x.forma === f)?.valor_impresso);
    e.maqs[m.id] = { de: paraDataHora(r?.periodo_de), ate: paraDataHora(r?.periodo_ate), foto: r?.foto_path ?? null, valores };
  }
  return e;
}

/** Número para gravar: vazio vira null; inválido ou negativo dá erro. */
function num(txt: string, onde: string, erros: string[]): number | null {
  const n = lerNumero(txt);
  if (n === null) return null;
  if (Number.isNaN(n)) { erros.push(`${onde}: "${txt}" não é um número`); return null; }
  if (n < 0) { erros.push(`${onde}: não pode ser negativo`); return null; }
  return n;
}

export function paraLinhas(e: Estado, d: DadosFechamento) {
  const fid = d.fechamento.id;
  const { cad } = d;
  const erros: string[] = [];
  const nomeBico = (id: string) => cad.bicos.find((b) => b.id === id)?.codigo ?? "";
  const nomeComb = (id: string) => cad.combustiveis.find((c) => c.id === id)?.nome ?? "";
  const nomeMaq = (id: string) => cad.maquininhas.find((m) => m.id === id)?.nome ?? "";
  const nomeSis = (s: Sistema) => (s === "posto" ? "Posto" : "Conveniência");

  const encerrantes = Object.entries(e.encerrantes).map(([bico_id, v]) => ({
    fechamento_id: fid, bico_id,
    leitura_final: num(v.leitura, `Encerrante ${nomeBico(bico_id)}`, erros),
    afericao_litros: num(v.afericao, `Aferição ${nomeBico(bico_id)}`, erros) ?? 0,
    foto_path: v.foto,
  }));
  const relatorios = SISTEMAS.map((s) => ({
    fechamento_id: fid, sistema: s, abrangencia: e.relatorios[s].abrangencia,
    total_geral: num(e.relatorios[s].total, `Total geral ${nomeSis(s)}`, erros), foto_path: e.relatorios[s].foto,
  }));
  const vendas = Object.entries(e.vendas).map(([k, v]) => {
    const [sistema, combustivel_id] = k.split(":");
    const onde = `${nomeSis(sistema as Sistema)} ${nomeComb(combustivel_id)}`;
    return { fechamento_id: fid, sistema, combustivel_id, litros: num(v.litros, `${onde} litros`, erros) ?? 0, valor: num(v.valor, `${onde} valor`, erros) ?? 0 };
  });
  const cupons = SISTEMAS.map((s) => {
    const r: Row = { fechamento_id: fid, sistema: s, foto_path: e.cupons[s].foto };
    for (const [k, rot] of CAMPOS_CUPOM) r[k] = num(e.cupons[s][k], `Cupom ${nomeSis(s)} — ${rot}`, erros);
    return r;
  });
  const relMaq = Object.entries(e.maqs).map(([maquininha_id, m]) => ({
    fechamento_id: fid, maquininha_id, periodo_de: m.de || null, periodo_ate: m.ate || null, foto_path: m.foto,
  }));
  const leitMaq = Object.entries(e.maqs).flatMap(([maquininha_id, m]) =>
    Object.entries(m.valores).map(([forma, v]) => ({
      fechamento_id: fid, maquininha_id, forma, valor_impresso: num(v, `${nomeMaq(maquininha_id)} ${forma}`, erros) ?? 0,
    })));
  const contagens = SISTEMAS.map((s) => ({
    fechamento_id: fid, sistema: s,
    dinheiro_contado: num(e.contagens[s].dinheiro, `Dinheiro contado ${nomeSis(s)}`, erros),
    cheques_contados: num(e.contagens[s].cheques, `Cheques ${nomeSis(s)}`, erros) ?? 0,
    envelope_cofre: num(e.contagens[s].cofre, `Envelope cofre ${nomeSis(s)}`, erros),
    troco_deixado: num(e.contagens[s].troco, `Troco deixado ${nomeSis(s)}`, erros),
  }));
  const pix = e.pix.map((p, i) => ({ fechamento_id: fid, valor: num(p.valor, `PIX direto ${i + 1}`, erros), horario: p.horario || null, comprovante_path: p.foto }));
  const saidas = e.saidas.map((s, i) => ({ fechamento_id: fid, sistema: s.sistema, valor: num(s.valor, `Saída ${i + 1}`, erros), motivo: s.motivo.trim(), comprovante_path: s.foto }));
  const recebimentos = e.recebimentos.map((r, i) => ({
    fechamento_id: fid, sistema: r.sistema, cliente_nome: r.cliente.trim(),
    cliente_id: cad.clientes.find((c) => c.nome.toLowerCase() === r.cliente.trim().toLowerCase())?.id ?? null,
    valor: num(r.valor, `Recebimento ${i + 1}`, erros), forma: r.forma,
  }));
  pix.forEach((p, i) => { if (!p.valor) erros.push(`PIX direto ${i + 1}: falta o valor`); });
  saidas.forEach((s, i) => { if (!s.valor || !s.motivo) erros.push(`Saída ${i + 1}: falta valor ou motivo`); });
  recebimentos.forEach((r, i) => { if (!r.valor || !r.cliente_nome) erros.push(`Recebimento ${i + 1}: falta cliente ou valor`); });

  return { erros, encerrantes, relatorios, vendas, cupons, relMaq, leitMaq, contagens, pix, saidas, recebimentos };
}

export type ConferenciaLitros = { combustivel: string; bicos: string; encerrante: number | null; vendido: number; diferenca: number | null; alerta: boolean };

/** Litros pelos encerrantes x litros dos relatórios (posto + conveniência), por combustível. */
export function conferirLitros(e: Estado, d: DadosFechamento): ConferenciaLitros[] {
  const { cad } = d;
  return cad.combustiveis.map((c) => {
    const bicos = cad.bicos.filter((b) => b.combustivel_id === c.id);
    let encerrante: number | null = 0;
    for (const b of bicos) {
      const atual = lerNumero(e.encerrantes[b.id]?.leitura);
      const ant = cad.anteriores.find((a) => a.bico_id === b.id)?.leitura;
      const af = lerNumero(e.encerrantes[b.id]?.afericao) ?? 0;
      if (atual === null || Number.isNaN(atual) || ant == null) { encerrante = null; break; }
      encerrante += atual - Number(ant) - (Number.isNaN(af) ? 0 : af);
    }
    let vendido = 0;
    for (const s of SISTEMAS) {
      const l = lerNumero(e.vendas[`${s}:${c.id}`]?.litros) ?? 0;
      const desconto = e.relatorios[s].abrangencia === "dia"
        ? Number(cad.lancadosAntes.find((x) => x.sistema === s && x.combustivel_id === c.id)?.litros ?? 0) : 0;
      vendido += (Number.isNaN(l) ? 0 : l) - desconto;
    }
    const diferenca = encerrante === null ? null : encerrante - vendido;
    return {
      combustivel: c.nome, bicos: bicos.map((b) => b.codigo).join(" e "),
      encerrante, vendido, diferenca,
      alerta: diferenca !== null && Math.abs(diferenca) > Number(cad.config.tolerancia_litros),
    };
  });
}

/** O que falta para enviar (espelha a validação do servidor em enviar_fechamento). */
export function pendencias(e: Estado, d: DadosFechamento, medicaoOk: boolean): { passo: number; txt: string }[] {
  const { cad } = d;
  const p: { passo: number; txt: string }[] = [];
  for (const b of cad.bicos) {
    const v = e.encerrantes[b.id];
    const atual = lerNumero(v.leitura);
    const ant = cad.anteriores.find((a) => a.bico_id === b.id)?.leitura;
    if (atual === null) p.push({ passo: 2, txt: `Encerrante ${b.codigo}: falta a leitura` });
    if (!v.foto) p.push({ passo: 2, txt: `Encerrante ${b.codigo}: falta a foto` });
    if (atual !== null && ant != null && atual < Number(ant)) p.push({ passo: 2, txt: `Encerrante ${b.codigo}: leitura menor que a anterior` });
  }
  for (const s of SISTEMAS) {
    const n = s === "posto" ? "posto" : "conveniência";
    if (!e.relatorios[s].total) p.push({ passo: 3, txt: `Relatório de vendas do ${n}: falta o total geral` });
    if (!e.relatorios[s].foto) p.push({ passo: 3, txt: `Relatório de vendas do ${n}: falta o print` });
    const passo = s === "posto" ? 4 : 5;
    if (!e.cupons[s].troco_inicial || !e.cupons[s].fechamento || !e.cupons[s].total_vendas) p.push({ passo, txt: `Cupom do ${n}: faltam valores` });
    if (!e.cupons[s].foto) p.push({ passo, txt: `Cupom do ${n}: falta a foto` });
    const c = e.contagens[s];
    if (!c.dinheiro || !c.cofre || !c.troco) p.push({ passo: 8, txt: `Dinheiro do ${n}: falta a contagem` });
  }
  for (const m of cad.maquininhas) {
    const v = e.maqs[m.id];
    if (!v.foto) p.push({ passo: 6, txt: `Maquininha ${m.nome}: falta a foto` });
    if (!v.de || !v.ate) p.push({ passo: 6, txt: `Maquininha ${m.nome}: falta o período impresso` });
  }
  if (d.fechamento.turno === 1 && !medicaoOk) p.push({ passo: 7, txt: "Medição dos tanques de hoje não foi lançada" });
  return p;
}
