import type { SupabaseClient } from "@supabase/supabase-js";

export type EstoqueTanque = {
  id: string; nome: string; capacidade: number | null;
  medido: number | null; dataMedicao: string | null;
  vendidoDesde: number; estimado: number | null; baixo: boolean;
};

/**
 * Estoque estimado de cada tanque = última medição da régua − litros que saíram das bombas desde então.
 * (Descargas de combustível ainda não entram: a medição da manhã seguinte corrige.)
 */
export async function estoqueEstimado(sb: SupabaseClient, minimo: number): Promise<EstoqueTanque[]> {
  const [{ data: tanques }, { data: bicos }, { data: medicoes }] = await Promise.all([
    sb.from("tanques").select("id,nome,capacidade_litros").eq("ativo", true).order("ordem"),
    sb.from("bicos").select("id,tanque_id").eq("ativo", true),
    sb.from("medicoes_tanque").select("tanque_id,data,litros").order("data", { ascending: false }).limit(60),
  ]);
  const ultimas = new Map<string, { data: string; litros: number }>();
  for (const m of medicoes ?? []) if (!ultimas.has(m.tanque_id) && m.litros != null) ultimas.set(m.tanque_id, { data: m.data, litros: Number(m.litros) });

  const datas = [...ultimas.values()].map((m) => m.data).sort();
  let leituras: { bico_id: string; leitura_final: number; leitura_anterior: number | null; afericao_litros: number; fechamentos: { data: string } }[] = [];
  if (datas.length) {
    const { data } = await sb.from("leituras_encerrante")
      .select("bico_id,leitura_final,leitura_anterior,afericao_litros,fechamentos!inner(data,status)")
      .gte("fechamentos.data", datas[0])
      .in("fechamentos.status", ["enviado", "aprovado"]);
    leituras = (data ?? []) as unknown as typeof leituras;
  }

  return (tanques ?? []).map((t) => {
    const ult = ultimas.get(t.id);
    const bicosT = new Set((bicos ?? []).filter((b) => b.tanque_id === t.id).map((b) => b.id));
    let vendido = 0;
    if (ult) {
      for (const l of leituras) {
        if (!bicosT.has(l.bico_id) || l.fechamentos.data < ult.data || l.leitura_anterior == null) continue;
        vendido += Number(l.leitura_final) - Number(l.leitura_anterior) - Number(l.afericao_litros ?? 0);
      }
    }
    const estimado = ult ? ult.litros - vendido : null;
    return {
      id: t.id, nome: t.nome, capacidade: t.capacidade_litros, medido: ult?.litros ?? null, dataMedicao: ult?.data ?? null,
      vendidoDesde: vendido, estimado, baixo: estimado != null && estimado < minimo,
    };
  });
}
