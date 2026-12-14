import "server-only";
import type { ContextoLeitura, TipoLeitura } from "./tipos";

// Para cada tipo de foto: o que pedir à IA e o formato exato (JSON Schema) da resposta.

const num = { anyOf: [{ type: "number" }, { type: "null" }] };
const txt = { anyOf: [{ type: "string" }, { type: "null" }] };
const obs = { type: "string", description: "Curta. O que ficou ilegível ou duvidoso; vazio se tudo ok." };

const obj = (props: Record<string, unknown>) => ({
  type: "object",
  properties: props,
  required: Object.keys(props),
  additionalProperties: false,
});

const NOME_FORMA: Record<string, string> = {
  credito: "crédito", debito: "débito", pix: "PIX", voucher: "voucher/vale alimentação", pre_pago: "pré-pago",
};

const REGRAS_GERAIS = `Você lê fotos e prints do fechamento de caixa de um posto de combustível no Brasil.
Regras:
- Números brasileiros: ponto separa milhar e vírgula separa decimal ("1.249,50" = 1249.5). Devolva números JSON normais (1249.5).
- Copie exatamente o que está impresso. Não calcule, não arredonde, não invente.
- Se um campo não aparece na foto ou está ilegível, devolva null e explique em "observacao".
- Campo que aparece zerado ("0,00") é 0, não null.`;

export function montarPedido(tipo: TipoLeitura, ctx: ContextoLeitura[TipoLeitura]): { instrucao: string; schema: object } {
  switch (tipo) {
    case "encerrante": {
      const c = ctx as ContextoLeitura["encerrante"];
      return {
        instrucao: `Foto do mostrador do bico ${c.bico} (${c.combustivel}). Leia o ENCERRANTE: o totalizador acumulado de VOLUME em litros (número grande, normalmente com 3 casas decimais). Ignore o valor em reais, o preço por litro e o volume da última venda.
${c.leitura_anterior != null ? `A leitura anterior deste bico foi ${c.leitura_anterior}. A leitura atual costuma ser um pouco maior (até alguns milhares de litros). Use isso só para não errar a posição da vírgula; se o número da foto for diferente do esperado, devolva o que está na foto e avise em observacao.` : ""}
"legivel" = false se não der para ler com segurança todos os dígitos.`,
        schema: obj({ leitura_final: num, legivel: { type: "boolean" }, observacao: obs }),
      };
    }
    case "relatorio_vendas": {
      const c = ctx as ContextoLeitura["relatorio_vendas"];
      const ids = c.combustiveis.map((x) => x.id);
      return {
        instrucao: `Print do "Relatório de Vendas por Produtos" do sistema do ${c.sistema}, do dia ${c.data}. O turno sendo fechado é o ${c.turno}º (${c.horario_turno}).
1) Para cada combustível abaixo, devolva os litros (quantidade) e o valor total vendido. Associe pelo nome do produto (ex.: "GASOLINA COMUM", "ETANOL", "ALCOOL", "DIESEL S500"):
${c.combustiveis.map((x) => `- id "${x.id}": ${x.nome} (sigla ${x.sigla})`).join("\n")}
Se um combustível não aparece no relatório, devolva litros 0 e valor 0.
2) total_geral: o total geral do relatório (todos os produtos).
3) abrangencia: "turno" se o período impresso cobre só esse turno; "dia" se cobre o dia inteiro (por exemplo, começa à meia-noite ou no início do expediente e o turno é o 2º). Se não houver período impresso, use "turno".`,
        schema: obj({
          abrangencia: { type: "string", enum: ["turno", "dia"] },
          combustiveis: {
            type: "array",
            items: obj({ combustivel_id: { type: "string", enum: ids }, litros: num, valor: num }),
          },
          total_geral: num,
          observacao: obs,
        }),
      };
    }
    case "cupom_caixa": {
      const c = ctx as ContextoLeitura["cupom_caixa"];
      return {
        instrucao: `Foto do cupom (impressão térmica) de FECHAMENTO DO CAIXA do sistema do ${c.sistema}, dia ${c.data}.
IMPORTANTE: IGNORE o cabeçalho (nome da empresa, data, horário, operador). Ele costuma sair com a tinta fraca e não é necessário. Não deixe de ler o resto por causa dele.
Comece a ler a partir da linha "(+) Troco Inicial:" e siga para baixo até o fim do cupom.
As linhas começam com sinais (+), (-) ou (=). Eles só indicam se o valor soma ou subtrai: devolva sempre o número POSITIVO, sem o sinal.
Se a impressão estiver fraca em alguma linha, leia o que for possível e coloque null só no campo realmente ilegível.
Mapeie cada linha impressa para o campo:
- troco_inicial: "Troco inicial" / "Fundo de caixa"
- entrada_dinheiro, entrada_cheque: entradas de dinheiro e de cheque
- saida_dinheiro, saida_cheque: saídas/sangrias de dinheiro e de cheque
- fechamento: valor de "Fechamento" / "Saldo final"
- trans_cofre: "Transferência para o cofre"
- troco_proximo: "Troco para o próximo caixa"
No resumo financeiro:
- vendas_titulo: "Vendas a título" / a prazo
- titulo_manual: "Título manual"
- cartao_credito, cartao_debito, vale_alimentacao
- a_vista: "Vendas à vista" / dinheiro
- deposito_pix: "Depósito/PIX"
- total_vendas: "Total vendas"
- total_recebimentos: "Total recebimentos"`,
        schema: obj({
          troco_inicial: num, entrada_dinheiro: num, entrada_cheque: num, saida_dinheiro: num, saida_cheque: num,
          fechamento: num, trans_cofre: num, troco_proximo: num, vendas_titulo: num, titulo_manual: num,
          cartao_credito: num, cartao_debito: num, vale_alimentacao: num, a_vista: num, deposito_pix: num,
          total_vendas: num, total_recebimentos: num, observacao: obs,
        }),
      };
    }
    case "maquininha": {
      const c = ctx as ContextoLeitura["maquininha"];
      const valores: Record<string, unknown> = {};
      for (const f of c.formas) valores[f] = num;
      return {
        instrucao: `Foto ou print do relatório de vendas da maquininha ${c.nome}. Dia do fechamento: ${c.data}.
1) Para cada forma de pagamento, o TOTAL vendido (somando todas as bandeiras, se o relatório separar por bandeira): ${c.formas.map((f) => `${f} = ${NOME_FORMA[f] ?? f}`).join("; ")}.
2) periodo_de e periodo_ate: o período impresso no relatório, no formato "AAAA-MM-DDTHH:MM" (ex.: "2026-12-12T14:05"). Se o ano não aparecer, use o ano de ${c.data}.`,
        schema: obj({ periodo_de: txt, periodo_ate: txt, valores: obj(valores), observacao: obs }),
      };
    }
    case "medicao": {
      const c = ctx as ContextoLeitura["medicao"];
      return {
        instrucao: `Foto ou print da medição dos tanques feita de manhã (régua). Pode ser o caderno, um papel ou a tela do sistema, com todos os tanques juntos.
Para cada tanque abaixo, devolva a régua em centímetros e o estoque em litros. Associe pelo produto escrito (Gasolina/G, Etanol/Álcool/A, Diesel/D):
${c.tanques.map((t) => `- id "${t.id}": ${t.nome}`).join("\n")}
É comum aparecer assim: "Diesel 69 (2.234)" = régua 69 cm e 2.234 litros. Se só tiver um dos dois números, devolva o outro como null.`,
        schema: obj({
          tanques: { type: "array", items: obj({ tanque_id: { type: "string", enum: c.tanques.map((t) => t.id) }, regua_cm: num, litros: num }) },
          observacao: obs,
        }),
      };
    }
    case "comprovante_pix":
      return {
        instrucao: `Comprovante de PIX recebido. Devolva o valor e o horário ("HH:MM").`,
        schema: obj({ valor: num, horario: txt, observacao: obs }),
      };
    case "recibo":
      return {
        instrucao: `Recibo ou nota de uma despesa paga com dinheiro do caixa. Devolva o valor total e um motivo curto (ex.: "água", "gás", "material de limpeza").`,
        schema: obj({ valor: num, motivo: txt, observacao: obs }),
      };
  }
}

export const SISTEMA_IA = REGRAS_GERAIS;
