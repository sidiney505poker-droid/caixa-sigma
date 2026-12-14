import Link from "next/link";
import { exigirPerfil } from "@/lib/supabase/server";
import { dataCurta } from "@/lib/turnos";
import { STATUS_COR, type StatusFechamento } from "@/lib/tipos";

type Linha = { id: string; data: string; turno: number; status: StatusFechamento; enviado_em: string | null; confirmou_leituras: boolean; perfis: { nome: string } | null };

export default async function PainelFechamentos({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const { sb } = await exigirPerfil("dono");
  let q = sb.from("fechamentos").select("id,data,turno,status,enviado_em,confirmou_leituras,perfis!fechamentos_funcionaria_id_fkey(nome)")
    .order("data", { ascending: false }).order("turno", { ascending: false }).limit(90);
  if (status) q = q.eq("status", status);
  const { data } = await q;
  const lista = (data ?? []) as unknown as Linha[];
  const filtros = [["", "Todos"], ["enviado", "Para revisar"], ["rascunho", "Em andamento"], ["reaberto", "Reabertos"], ["aprovado", "Aprovados"]];

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4 pb-16">
      <div className="flex gap-2 overflow-x-auto">
        {filtros.map(([v, r]) => (
          <Link key={v} href={v ? `/dono?status=${v}` : "/dono"}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${(status ?? "") === v ? "bg-marca text-white" : "bg-white text-zinc-700 ring-1 ring-zinc-200"}`}>{r}</Link>
        ))}
      </div>
      {lista.length === 0 && <p className="cartao text-center text-zinc-500">Nenhum fechamento.</p>}
      <div className="cartao divide-y divide-zinc-100 p-0">
        {lista.map((f) => (
          <Link key={f.id} href={`/dono/fechamentos/${f.id}`} className="flex items-center justify-between gap-3 px-4 py-3 active:bg-zinc-50">
            <div className="min-w-0">
              <p className="font-semibold capitalize">{dataCurta(f.data)} · {f.turno}º turno</p>
              <p className="truncate text-sm text-zinc-500">
                {f.perfis?.nome}
                {f.confirmou_leituras && <span className="text-amber-700"> · litros fora da tolerância (confirmado)</span>}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_COR[f.status]}`}>{f.status}</span>
          </Link>
        ))}
      </div>
      <p className="text-center text-xs text-zinc-400">Conferências automáticas e painel de vendas chegam na etapa 2.</p>
    </main>
  );
}
