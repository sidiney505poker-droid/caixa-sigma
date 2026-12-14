// Tipos de foto que o app sabe ler, o que manda de contexto e o que recebe de volta.

export type TipoLeitura =
  | "encerrante"
  | "relatorio_vendas"
  | "cupom_caixa"
  | "maquininha"
  | "medicao"
  | "comprovante_pix"
  | "recibo";

export type ContextoLeitura = {
  encerrante: { bico: string; combustivel: string; leitura_anterior: number | null };
  relatorio_vendas: { sistema: string; turno: number; horario_turno: string; data: string; combustiveis: { id: string; nome: string; sigla: string }[] };
  cupom_caixa: { sistema: string; data: string };
  maquininha: { nome: string; formas: string[]; data: string };
  medicao: { tanques: { id: string; nome: string }[] };
  comprovante_pix: { data: string };
  recibo: { data: string };
};

type N = number | null;

export type ResultadoLeitura = {
  encerrante: { leitura_final: N; legivel: boolean; observacao: string };
  relatorio_vendas: {
    abrangencia: "turno" | "dia";
    combustiveis: { combustivel_id: string; litros: N; valor: N }[];
    total_geral: N;
    observacao: string;
  };
  cupom_caixa: Record<
    | "troco_inicial" | "entrada_dinheiro" | "entrada_cheque" | "saida_dinheiro" | "saida_cheque" | "fechamento"
    | "trans_cofre" | "troco_proximo" | "vendas_titulo" | "titulo_manual" | "cartao_credito" | "cartao_debito"
    | "vale_alimentacao" | "a_vista" | "deposito_pix" | "total_vendas" | "total_recebimentos",
    N
  > & { observacao: string };
  maquininha: { periodo_de: string | null; periodo_ate: string | null; valores: Record<string, N>; observacao: string };
  medicao: { tanques: { tanque_id: string; regua_cm: N; litros: N }[]; observacao: string };
  comprovante_pix: { valor: N; horario: string | null; observacao: string };
  recibo: { valor: N; motivo: string | null; observacao: string };
};
