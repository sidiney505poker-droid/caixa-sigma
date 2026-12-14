import Link from "next/link";
import { exigirPerfil } from "@/lib/supabase/server";
import { dataCurta } from "@/lib/turnos";
import { STATUS_COR, type StatusFechamento } from "@/lib/tipos";
import { apurarCada, SELECT_APURACAO, textoDiferenca, type FechamentoCompleto } from "@/lib/apuracao";
import { reais } from "@/lib/numeros";

type Linha = FechamentoCompleto & { status: StatusFechamento; perfis: { nome: string } | null };

export default async function ListaFechamentos({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const { sb } = await exigirPerfil("dono");
  let q = sb.from("fechamentos").select(`${SELECT_APURACAO},perfis!fechamentos_funcionaria_id_fkey(nome)`)
    .order("data", { ascending: false }).order("turno", { ascending: false }).limit(90);
  if (status) q = q.eq("status", status);
  const [{ data }, { data: combustiveis }, { data: bicos }, { data: conf }] = await Promise.all([
    q,
    sb.from("combustiveis").select("id,nome,sigla").eq("ativo", true).order("ordem"),
    sb.from("bicos").select("id,combustivel_id,tanque_id").eq("ativo", true),
    sb.from("configuracoes").select("tolerancia_litros").single(),
  ]);
  const lista = (data ?? []) as unknown as Linha[];
  const cad = { combustiveis: combustiveis ?? [], bicos: bicos ?? [] };
  const apur = apurarCada(lista.filter((f) => f.status !== "rascunho"), cad);
  const tol = Number(conf?.tolerancia_litros ?? 2);
  const filtros = [["", "Todos"], ["enviado", "Para revisar"], ["rascunho", "Em andamento"], ["reaberto", "Reabertos"], ["aprovado", "Aprovados"]];

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4 pb-16">
      <div className="flex gap-2 overflow-x-auto">
        {filtros.map(([v, r]) => (
          <Link key={v} href={v ? `/dono/fechamentos?status=${v}` : "/dono/fechamentos"}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${(status ?? "") === v ? "bg-marca text-white" : "bg-white text-zinc-700 ring-1 ring-zinc-200"}`}>{r}</Link>
        ))}
      </div>
      {lista.length === 0 && <p className="cartao text-center text-zinc-500">Nenhum fechamento.</p>}
      <div className="cartao divide-y divide-zinc-100 p-0">
        {lista.map((f) => {
          const a = apur.get(f.id);
          const difs = a?.combustiveis.map((c) => ({ c, d: textoDiferenca(c.diferenca, tol) })).filter((x) => x.d.alerta) ?? [];
          return (
            <Link key={f.id} href={`/dono/fechamentos/${f.id}`} className="block px-4 py-3 active:bg-zinc-50">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold capitalize">{dataCurta(f.data)} · {f.turno}º turno</p>
                  <p className="truncate text-sm text-zinc-500">
                    {f.perfis?.nome}{a && <> · {Math.round(a.litrosBombas).toLocaleString("pt-BR")} L · {reais(a.faturamento.total)}</>}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_COR[f.status]}`}>{f.status}</span>
              </div>
              {difs.length > 0 && (
                <p className="mt-1 text-sm">
                  {difs.map(({ c, d }, i) => <span key={c.id} className={d.cor}>{i > 0 && " · "}{c.nome.split(" ")[0]} {d.txt}</span>)}
                </p>
              )}
            </Link>
          );
        })}
      </div>
    </main>
  );
}
