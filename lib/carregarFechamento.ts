import type { SupabaseClient } from "@supabase/supabase-js";
import type { Bico, Combustivel, Config, Fechamento, Maquininha, Tanque } from "./tipos";

/** Carrega tudo o que o passo a passo precisa para um fechamento. Respeita as regras de acesso do usuário logado. */
export async function carregarFechamento(sb: SupabaseClient, id: string) {
  const { data: fechamento } = await sb.from("fechamentos").select("*").eq("id", id).single<Fechamento>();
  if (!fechamento) return null;

  const porF = (t: string) => sb.from(t).select("*").eq("fechamento_id", id);
  const [
    combustiveis, bicos, maquininhas, tanques, config, clientes, anteriores, lancadosAntes, feriados,
    encerrantes, relatorios, vendas, cupons, relMaq, leitMaq, contagens, pix, saidas, recebimentos,
  ] = await Promise.all([
    sb.from("combustiveis").select("*").eq("ativo", true).order("ordem"),
    sb.from("bicos").select("*").eq("ativo", true).order("ordem"),
    sb.from("maquininhas").select("*").eq("ativa", true).order("ordem"),
    sb.from("tanques").select("*").eq("ativo", true).order("ordem"),
    sb.from("configuracoes").select("*").single(),
    sb.from("clientes_prazo").select("id,nome").eq("ativo", true).order("nome"),
    sb.rpc("ultimas_leituras", { p_data: fechamento.data, p_turno: fechamento.turno }),
    sb.rpc("litros_lancados_antes", { p_data: fechamento.data, p_turno: fechamento.turno }),
    sb.from("feriados").select("*"),
    porF("leituras_encerrante"), porF("relatorios_venda"), porF("vendas_combustivel"), porF("cupons_caixa"),
    porF("relatorios_maquininha"), porF("leituras_maquininha"), porF("contagens_caixa"),
    porF("pix_direto"), porF("saidas_caixa"), porF("recebimentos_prazo"),
  ]);

  return {
    fechamento,
    cad: {
      combustiveis: (combustiveis.data ?? []) as Combustivel[],
      bicos: (bicos.data ?? []) as Bico[],
      maquininhas: (maquininhas.data ?? []) as Maquininha[],
      tanques: (tanques.data ?? []) as Tanque[],
      config: (config.data ?? { tolerancia_litros: 2, tolerancia_estoque_litros: 150, tolerancia_reais: 1, horario_troca_feriado: "13:30" }) as Config,
      clientes: (clientes.data ?? []) as { id: string; nome: string }[],
      feriados: (feriados.data ?? []) as { data: string; turnos: number }[],
      anteriores: (anteriores.data ?? []) as { bico_id: string; leitura: number; data: string; turno: number }[],
      lancadosAntes: (lancadosAntes.data ?? []) as { sistema: string; combustivel_id: string; litros: number }[],
    },
    linhas: {
      encerrantes: encerrantes.data ?? [], relatorios: relatorios.data ?? [], vendas: vendas.data ?? [],
      cupons: cupons.data ?? [], relMaq: relMaq.data ?? [], leitMaq: leitMaq.data ?? [], contagens: contagens.data ?? [],
      pix: pix.data ?? [], saidas: saidas.data ?? [], recebimentos: recebimentos.data ?? [],
    },
  };
}

export type DadosFechamento = NonNullable<Awaited<ReturnType<typeof carregarFechamento>>>;
