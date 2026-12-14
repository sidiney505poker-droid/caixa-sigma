import Link from "next/link";
import { exigirPerfil } from "@/lib/supabase/server";
import Topo from "@/components/Topo";
import NovoFechamento from "@/components/NovoFechamento";
import { dataCurta } from "@/lib/turnos";
import { STATUS_COR, type Fechamento } from "@/lib/tipos";

export default async function Caixa() {
  const { sb, perfil } = await exigirPerfil();
  const [{ data: fechamentos }, { data: feriados }, { data: config }] = await Promise.all([
    sb.from("fechamentos").select("*").eq("funcionaria_id", perfil.id).order("data", { ascending: false }).order("turno", { ascending: false }).limit(20),
    sb.from("feriados").select("*"),
    sb.from("configuracoes").select("horario_troca_feriado").single(),
  ]);
  const lista = (fechamentos ?? []) as Fechamento[];
  const abertos = lista.filter((f) => f.status === "rascunho" || f.status === "reaberto");
  const enviados = lista.filter((f) => f.status === "enviado" || f.status === "aprovado");

  return (
    <>
      <Topo nome={perfil.nome} titulo="Fechamento de caixa" />
      <main className="mx-auto max-w-xl space-y-5 p-4 pb-16">
        {abertos.length > 0 && (
          <section className="space-y-2">
            <h2 className="titulo">Continuar</h2>
            {abertos.map((f) => (
              <Link key={f.id} href={`/caixa/${f.id}`} className="cartao flex items-center justify-between active:bg-zinc-50">
                <div>
                  <p className="font-semibold capitalize">{dataCurta(f.data)} · {f.turno}º turno</p>
                  {f.status === "reaberto" && <p className="text-sm text-rose-700">O Sidiney reabriu para você corrigir</p>}
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_COR[f.status]}`}>{f.status}</span>
              </Link>
            ))}
          </section>
        )}

        <NovoFechamento funcionariaId={perfil.id} feriados={feriados ?? []} trocaFeriado={config?.horario_troca_feriado ?? "13:30"} />

        <Link href="/caixa/medicao" className="cartao flex items-center gap-3 active:bg-zinc-50">
          <span className="text-2xl">📏</span>
          <div>
            <p className="font-semibold">Medição dos tanques</p>
            <p className="text-sm text-zinc-500">Régua da manhã: lance logo depois de medir</p>
          </div>
        </Link>

        {enviados.length > 0 && (
          <section className="space-y-2">
            <h2 className="titulo">Enviados</h2>
            <div className="cartao divide-y divide-zinc-100 p-0">
              {enviados.map((f) => (
                <div key={f.id} className="flex items-center justify-between px-4 py-3">
                  <p className="capitalize">{dataCurta(f.data)} · {f.turno}º turno</p>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_COR[f.status]}`}>{f.status}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
