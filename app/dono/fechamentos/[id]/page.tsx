import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPerfil } from "@/lib/supabase/server";
import { carregarFechamento } from "@/lib/carregarFechamento";
import { nomeDia } from "@/lib/turnos";
import { litros, reais } from "@/lib/numeros";
import { CAMPOS_CUPOM, NOME_FORMA, NOME_SISTEMA, SISTEMAS, STATUS_COR } from "@/lib/tipos";
import { aprovar, reabrir } from "./acoes";
import { apurarCada, SELECT_APURACAO, type FechamentoCompleto } from "@/lib/apuracao";
import ResumoApuracao from "@/components/ResumoApuracao";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

function Foto({ url, rotulo }: { url?: string; rotulo: string }) {
  if (!url) return <span className="inline-block rounded bg-rose-50 px-2 py-1 text-xs text-rose-700">sem {rotulo.toLowerCase()}</span>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={rotulo} className="h-20 w-20 rounded-lg object-cover ring-1 ring-zinc-200" />
    </a>
  );
}

const Linha = ({ r, v }: { r: string; v: React.ReactNode }) => (
  <div className="flex justify-between gap-3 py-1 text-sm"><span className="text-zinc-600">{r}</span><span className="text-right font-medium">{v}</span></div>
);

export default async function DetalheFechamento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await exigirPerfil("dono");
  const dados = await carregarFechamento(sb, id);
  if (!dados) notFound();
  const { fechamento: f, cad, linhas } = dados;

  const [{ data: func }, { data: medicoes }, { data: historico }, { data: doDia }] = await Promise.all([
    sb.from("perfis").select("nome").eq("id", f.funcionaria_id).single(),
    sb.from("medicoes_tanque").select("*").eq("data", f.data),
    sb.from("historico_alteracoes").select("*, perfis:alterado_por(nome)").eq("fechamento_id", id).order("alterado_em", { ascending: false }).limit(50),
    sb.from("fechamentos").select(SELECT_APURACAO).eq("data", f.data).lte("turno", f.turno),
  ]);
  const resumo = apurarCada((doDia ?? []) as unknown as FechamentoCompleto[], cad).get(id);

  // URLs assinadas de todas as fotos de uma vez
  const caminhos = [
    ...linhas.encerrantes.map((x: Row) => x.foto_path), ...linhas.relatorios.map((x: Row) => x.foto_path),
    ...linhas.cupons.map((x: Row) => x.foto_path), ...linhas.relMaq.map((x: Row) => x.foto_path),
    ...linhas.pix.map((x: Row) => x.comprovante_path), ...linhas.saidas.map((x: Row) => x.comprovante_path),
    ...(medicoes ?? []).map((x: Row) => x.foto_path),
  ].filter(Boolean) as string[];
  const urls: Record<string, string> = {};
  if (caminhos.length) {
    const { data } = await sb.storage.from("fotos").createSignedUrls(caminhos, 3600);
    data?.forEach((d) => { if (d.path && d.signedUrl) urls[d.path] = d.signedUrl; });
  }
  const u = (p?: string | null) => (p ? urls[p] : undefined);
  const comb = (id: string) => cad.combustiveis.find((c) => c.id === id)?.nome;

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4 pb-16">
      <div className="cartao space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-bold capitalize">{nomeDia(f.data)}</p>
            <p className="text-zinc-600">{f.turno}º turno · {func?.nome}</p>
            {f.enviado_em && <p className="text-xs text-zinc-500">Enviado em {new Date(f.enviado_em).toLocaleString("pt-BR")}</p>}
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_COR[f.status]}`}>{f.status}</span>
        </div>
                {f.observacao && <p className="rounded-lg bg-zinc-50 p-2 text-sm"><b>Observação:</b> {f.observacao}</p>}
        <div className="flex flex-wrap gap-2">
          {f.status === "enviado" && <form action={aprovar.bind(null, f.id)}><button className="botao">Aprovar</button></form>}
          {f.status !== "rascunho" && f.status !== "reaberto" && <form action={reabrir.bind(null, f.id)}><button className="botao-sec">Reabrir para a funcionária</button></form>}
          <Link href={`/dono/fechamentos/${f.id}/editar`} className="botao-sec">Corrigir valores</Link>
        </div>
      </div>

      {resumo && <ResumoApuracao a={resumo} tolerancia={Number(cad.config.tolerancia_litros)} titulo="Resumo do turno" />}

      <section className="cartao">
        <p className="titulo mb-2">Encerrantes</p>
        {cad.bicos.map((b) => {
          const l = linhas.encerrantes.find((x: Row) => x.bico_id === b.id);
          const ant = l?.leitura_anterior ?? cad.anteriores.find((a) => a.bico_id === b.id)?.leitura;
          const vendido = l?.leitura_final != null && ant != null ? Number(l.leitura_final) - Number(ant) - Number(l.afericao_litros ?? 0) : null;
          return (
            <div key={b.id} className="flex items-center gap-3 border-t border-zinc-100 py-2 first:border-0">
              <div className="flex-1 text-sm">
                <p className="font-semibold">{b.codigo} · {comb(b.combustivel_id)}</p>
                <p>Final: {l?.leitura_final ?? "—"} · Anterior: {ant ?? "—"}</p>
                <p>Saída: {litros(vendido)}{Number(l?.afericao_litros) > 0 && ` (aferição ${l.afericao_litros} L)`}</p>
              </div>
            </div>
          );
        })}
      </section>

      {SISTEMAS.map((s) => {
        const rel = linhas.relatorios.find((x: Row) => x.sistema === s);
        const cup = linhas.cupons.find((x: Row) => x.sistema === s);
        const cont = linhas.contagens.find((x: Row) => x.sistema === s);
        return (
          <section key={s} className="cartao space-y-3">
            <p className="titulo">{NOME_SISTEMA[s]}</p>
            <div>
              <p className="font-semibold">Relatório de vendas {rel?.abrangencia === "dia" && <span className="text-xs font-normal text-amber-700">(dia inteiro)</span>}</p>
              {cad.combustiveis.map((c) => {
                const v = linhas.vendas.find((x: Row) => x.sistema === s && x.combustivel_id === c.id);
                return Number(v?.litros) > 0 || Number(v?.valor) > 0 ? <Linha key={c.id} r={c.nome} v={`${litros(v.litros)} · ${reais(v.valor)}`} /> : null;
              })}
              <Linha r="Total geral" v={reais(rel?.total_geral)} />
              <Foto url={u(rel?.foto_path)} rotulo="Print" />
            </div>
            <div>
              <p className="font-semibold">Cupom de fechamento</p>
              {CAMPOS_CUPOM.map(([k, r]) => <Linha key={k} r={r} v={reais(cup?.[k])} />)}
              <Foto url={u(cup?.foto_path)} rotulo="Foto" />
            </div>
            <div>
              <p className="font-semibold">Contagem da gaveta</p>
              <Linha r="Dinheiro contado" v={reais(cont?.dinheiro_contado)} />
              <Linha r="Cheques" v={reais(cont?.cheques_contados)} />
              <Linha r="Envelope cofre" v={reais(cont?.envelope_cofre)} />
              <Linha r="Troco deixado" v={reais(cont?.troco_deixado)} />
            </div>
          </section>
        );
      })}

      <section className="cartao space-y-3">
        <p className="titulo">Maquininhas</p>
        {cad.maquininhas.map((m) => {
          const r = linhas.relMaq.find((x: Row) => x.maquininha_id === m.id);
          return (
            <div key={m.id} className="border-t border-zinc-100 pt-2 first:border-0">
              <p className="font-semibold">{m.nome}</p>
              <p className="text-xs text-zinc-500">
                {r?.periodo_de ? new Date(r.periodo_de).toLocaleString("pt-BR") : "?"} até {r?.periodo_ate ? new Date(r.periodo_ate).toLocaleString("pt-BR") : "?"}
              </p>
              {m.formas.map((fm) => <Linha key={fm} r={NOME_FORMA[fm]} v={reais(linhas.leitMaq.find((x: Row) => x.maquininha_id === m.id && x.forma === fm)?.valor_impresso)} />)}
              <Foto url={u(r?.foto_path)} rotulo="Foto" />
            </div>
          );
        })}
      </section>

      <section className="cartao space-y-2">
        <p className="titulo">PIX direto, saídas e recebimentos</p>
        {linhas.pix.length === 0 && linhas.saidas.length === 0 && linhas.recebimentos.length === 0 && <p className="text-sm text-zinc-500">Nenhum lançamento.</p>}
        {linhas.pix.map((p: Row) => (
          <div key={p.id} className="flex items-center gap-3"><Foto url={u(p.comprovante_path)} rotulo="Comprovante" /><p className="text-sm">PIX direto {reais(p.valor)} {p.horario?.slice(0, 5)}</p></div>
        ))}
        {linhas.saidas.map((p: Row) => (
          <div key={p.id} className="flex items-center gap-3">{p.comprovante_path && <Foto url={u(p.comprovante_path)} rotulo="Recibo" />}<p className="text-sm">Saída ({p.sistema}) {reais(p.valor)}: {p.motivo}</p></div>
        ))}
        {linhas.recebimentos.map((p: Row) => <p key={p.id} className="text-sm">Recebimento ({p.sistema}) {p.cliente_nome}: {reais(p.valor)} em {p.forma}</p>)}
      </section>

      <section className="cartao">
        <p className="titulo mb-2">Medição dos tanques do dia</p>
        {(medicoes ?? []).length === 0 && <p className="text-sm text-zinc-500">Não lançada.</p>}
        {cad.tanques.map((t) => {
          const m = (medicoes ?? []).find((x: Row) => x.tanque_id === t.id);
          return m ? (
            <div key={t.id} className="flex items-center gap-3 py-1"><Foto url={u(m.foto_path)} rotulo="Foto" /><p className="text-sm">{t.nome}: {m.regua_cm} cm · {Number(m.litros).toLocaleString("pt-BR")} L</p></div>
          ) : null;
        })}
      </section>

      {(historico ?? []).length > 0 && (
        <section className="cartao">
          <p className="titulo mb-2">Histórico de alterações</p>
          {(historico ?? []).map((h: Row) => {
            const mud = h.antes && h.depois ? Object.keys(h.depois).filter((k) => k !== "atualizado_em" && JSON.stringify(h.antes[k]) !== JSON.stringify(h.depois[k])) : [];
            return (
              <div key={h.id} className="border-t border-zinc-100 py-2 text-sm first:border-0">
                <p className="text-zinc-500">{new Date(h.alterado_em).toLocaleString("pt-BR")} · {h.perfis?.nome ?? "sistema"} · {h.tabela}</p>
                {mud.map((k) => <p key={k}><b>{k}</b>: {String(h.antes[k] ?? "—")} → {String(h.depois[k] ?? "—")}</p>)}
                {h.operacao === "DELETE" && <p>registro apagado</p>}
              </div>
            );
          })}
        </section>
      )}
    </main>
  );
}
