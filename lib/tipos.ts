export type Sistema = "posto" | "conveniencia";
export const SISTEMAS: Sistema[] = ["posto", "conveniencia"];
export const NOME_SISTEMA: Record<Sistema, string> = { posto: "Posto (pista)", conveniencia: "Conveniência" };

export type Combustivel = { id: string; nome: string; sigla: string; ordem: number; ativo: boolean };
export type Tanque = { id: string; nome: string; combustivel_id: string; capacidade_litros: number | null; ordem: number; ativo: boolean };
export type Bico = { id: string; codigo: string; combustivel_id: string; tanque_id: string | null; ordem: number; ativo: boolean };
export type Maquininha = { id: string; nome: string; operadora: string; formas: string[]; ordem: number; ativa: boolean };
export type Config = { tolerancia_litros: number; tolerancia_estoque_litros: number; tolerancia_reais: number; horario_troca_feriado: string };

export type StatusFechamento = "rascunho" | "enviado" | "aprovado" | "reaberto";
export type Fechamento = {
  id: string; data: string; turno: number; funcionaria_id: string; observacao: string | null;
  status: StatusFechamento; confirmou_leituras: boolean; enviado_em: string | null; atualizado_em: string;
};

export const NOME_FORMA: Record<string, string> = {
  credito: "Crédito", debito: "Débito", pix: "PIX", voucher: "Voucher alimentação", pre_pago: "Pré-pago",
};

export const STATUS_COR: Record<StatusFechamento, string> = {
  rascunho: "bg-zinc-200 text-zinc-700",
  enviado: "bg-amber-100 text-amber-800",
  aprovado: "bg-emerald-100 text-emerald-800",
  reaberto: "bg-rose-100 text-rose-800",
};

// Campos do cupom de fechamento, na mesma ordem do papel
export const CAMPOS_CUPOM_CAIXA = [
  ["troco_inicial", "Troco inicial"],
  ["entrada_dinheiro", "Entrada dinheiro"],
  ["entrada_cheque", "Entrada cheque"],
  ["saida_dinheiro", "Saída dinheiro"],
  ["saida_cheque", "Saída cheque"],
  ["fechamento", "Fechamento"],
  ["trans_cofre", "Transferência para o cofre"],
  ["troco_proximo", "Troco para o próximo caixa"],
] as const;

export const CAMPOS_CUPOM_RESUMO = [
  ["vendas_titulo", "Vendas a título (a prazo)"],
  ["titulo_manual", "Título manual"],
  ["cartao_credito", "Cartão crédito"],
  ["cartao_debito", "Cartão débito"],
  ["vale_alimentacao", "Vale alimentação"],
  ["a_vista", "Vendas à vista (dinheiro)"],
  ["deposito_pix", "Depósito/PIX"],
  ["total_vendas", "Total vendas"],
  ["total_recebimentos", "Total recebimentos"],
] as const;

export const CAMPOS_CUPOM = [...CAMPOS_CUPOM_CAIXA, ...CAMPOS_CUPOM_RESUMO];
export type CampoCupom = (typeof CAMPOS_CUPOM)[number][0];
