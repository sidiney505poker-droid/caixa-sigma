import Link from "next/link";
import { exigirPerfil } from "@/lib/supabase/server";
import { apurarCada, somar, SELECT_APURACAO, type FechamentoCompleto } from "@/lib/apuracao";
import { estoqueEstimado } from "@/lib/estoque";
import ResumoApuracao from "@/components/ResumoApuracao";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function mesAtual() {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function deslocar(mes: string, delta: number) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(a, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default async function Painel({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes: mesParam } = await searchParams;
  const mes = /^\d{4}-\d{2}$/.test(mesParam ?? "") ? mesParam! : mesAtual();
  const [ano, m] = mes.split("-").map(Number);
  const inicio = `${mes}-01`;
  const fim = `${deslocar(mes, 1)}-01`;
  const { sb } = await exigirPerfil("dono");

  const [{ data: fechs }, { data: combustiveis }, { data: bicos }, { data: conf }, { count: paraRevisar }] = await Promise.all([
    sb.from("fechamentos").select(SELECT_APURACAO).gte("data", inicio).lt("data", fim).in("status", ["enviado", "aprovado"]),
    sb.from("combustiveis").select("id,nome,sigla").eq("ativo", true).order("ordem"),
    sb.from("bicos").select("id,combustivel_id,tanque_id").eq("ativo", true),
    sb.from("configuracoes").select("*").single(),
    sb.from("fechamentos").select("id", { count: "exact", head: true }).eq("status", "enviado"),
  ]);
  const cad = { combustiveis: combustiveis ?? [], bicos: bicos ?? [] };
  const lista = (fechs ?? []) as unknown as FechamentoCompleto[];
  const total = somar([...apurarCada(lista, cad).values()], cad);
  const minimo = Number(conf?.estoque_minimo_litros ?? 1500);
  const estoque = await estoqueEstimado(sb, minimo);
  const baixos = estoque.filter((t) => t.baixo);
  const ehMesAtual = mes === mesAtual();

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4 pb-16">
      {baixos.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-900">
          <p className="font-bold">⛽ Estoque baixo</p>
          {baixos.map((t) => (
            <p key={t.id}>{t.nome}: cerca de <b>{Math.round(t.estimado!).toLocaleString("pt-BR")} L</b> (abaixo de {minimo.toLocaleString("pt-BR")} L)</p>
          ))}
        </div>
      )}

      {(paraRevisar ?? 0) > 0 && (
        <Link href="/dono/fechamentos?status=enviado" className="block rounded-xl bg-amber-50 p-3 text-amber-900 ring-1 ring-amber-200">
          📋 {paraRevisar} fechamento(s) para revisar →
        </Link>
      )}

      <div className="flex items-center justify-between">
        <Link href={`/dono?mes=${deslocar(mes, -1)}`} className="botao-sec px-3 py-2">‹</Link>
        <p className="text-lg font-bold capitalize">{MESES[m - 1]} de {ano}</p>
        <Link href={`/dono?mes=${deslocar(mes, 1)}`} className={`botao-sec px-3 py-2 ${ehMesAtual ? "pointer-events-none opacity-30" : ""}`}>›</Link>
      </div>

      {total.qtdFechamentos === 0 ? (
        <p className="cartao text-center text-zinc-500">Nenhum fechamento enviado neste mês.</p>
      ) : (
        <ResumoApuracao a={total} tolerancia={Number(conf?.tolerancia_litros ?? 2) * total.qtdFechamentos} titulo={`Apuração do mês · ${total.qtdFechamentos} fechamento(s)`} />
      )}

      <section className="cartao space-y-2">
        <p className="titulo">Tanques</p>
        {estoque.map((t) => (
          <div key={t.id} className="border-t border-zinc-100 pt-2 first:border-0 first:pt-0">
            <div className="flex items-baseline justify-between">
              <p className="font-medium">{t.nome}</p>
              <p className={`text-lg font-bold ${t.baixo ? "text-rose-700" : "text-zinc-900"}`}>
                {t.estimado == null ? "—" : `${Math.round(t.estimado).toLocaleString("pt-BR")} L`}
              </p>
            </div>
            {t.capacidade && t.estimado != null && (
              <div className="mt-1 h-2 rounded-full bg-zinc-100">
                <div className={`h-2 rounded-full ${t.baixo ? "bg-rose-500" : "bg-marca"}`} style={{ width: `${Math.max(0, Math.min(100, (t.estimado / t.capacidade) * 100))}%` }} />
              </div>
            )}
            <p className="text-xs text-zinc-500">
              {t.dataMedicao
                ? `Régua de ${t.dataMedicao.split("-").reverse().join("/")}: ${Math.round(t.medido!).toLocaleString("pt-BR")} L − ${Math.round(t.vendidoDesde).toLocaleString("pt-BR")} L vendidos desde então`
                : "Sem medição lançada"}
            </p>
          </div>
        ))}
        <p className="text-xs text-zinc-500">Estimativa: descargas recebidas só entram na próxima medição da régua. Alerta abaixo de {minimo.toLocaleString("pt-BR")} L (muda em Cadastros).</p>
      </section>
    </main>
  );
}
