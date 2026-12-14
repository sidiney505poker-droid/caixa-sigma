"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";
import type { DadosFechamento } from "@/lib/carregarFechamento";
import { conferirLitros, estadoInicial, paraLinhas, pendencias, type Estado } from "@/lib/estadoFechamento";
import { CAMPOS_CUPOM, CAMPOS_CUPOM_CAIXA, CAMPOS_CUPOM_RESUMO, NOME_FORMA, NOME_SISTEMA, SISTEMAS, type Sistema } from "@/lib/tipos";
import { litros as fmtL, paraCampo } from "@/lib/numeros";

/** Valor lido pela IA para o campo de texto; null/undefined não altera. */
const lido = (n: number | null | undefined, casas = 2) => (n == null ? undefined : paraCampo(n, casas));
const semVazios = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
import { horarioTurno, nomeDia } from "@/lib/turnos";
import { lerFoto } from "@/lib/leitura/ler";
import CampoNumero from "./CampoNumero";
import FotoCampo from "./FotoCampo";
import FormMedicao from "./FormMedicao";

const PASSOS = ["Abertura", "Encerrantes", "Relatórios de vendas", "Cupom do posto", "Cupom da conveniência", "Maquininhas", "Medição dos tanques", "Dinheiro, PIX e envio"];

type Props = { dados: DadosFechamento; nomeFuncionaria: string; modo: "funcionaria" | "dono" };

export default function PassoAPasso({ dados, nomeFuncionaria, modo }: Props) {
  const router = useRouter();
  const { fechamento: f, cad } = dados;
  const chaveLocal = `fechamento:${f.id}`;
  const [estado, setEstado] = useState<Estado>(() => estadoInicial(dados));
  const [passo, setPasso] = useState(1);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro" | "info"; txt: string } | null>(null);
  const [errosEnvio, setErrosEnvio] = useState<string[]>([]);
  const [enviado, setEnviado] = useState(false);
  const [medicaoOk, setMedicaoOk] = useState(false);
  const pendenteLocal = useRef(false);
  const pasta = f.id;

  // Recupera rascunho guardado no celular (ex.: internet caiu antes de salvar)
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(chaveLocal);
      if (salvo) {
        const { estado: e, pendente, em } = JSON.parse(salvo);
        if (pendente && new Date(em) > new Date(f.atualizado_em)) {
          setEstado(e);
          pendenteLocal.current = true;
          setAviso({ tipo: "info", txt: "Recuperamos o que estava guardado no celular. Toque em Salvar para enviar ao sistema." });
        }
      }
    } catch { /* sem armazenamento local */ }
  }, [chaveLocal, f.atualizado_em]);

  // Guarda cada alteração no celular
  const alterar = useCallback((fn: (e: Estado) => Estado) => {
    setEstado((s) => {
      const novo = fn(s);
      pendenteLocal.current = true;
      try { localStorage.setItem(chaveLocal, JSON.stringify({ estado: novo, pendente: true, em: new Date().toISOString() })); } catch { /* cheio */ }
      return novo;
    });
  }, [chaveLocal]);

  const verificarMedicao = useCallback(async () => {
    const { count } = await supabaseNavegador().from("medicoes_tanque").select("id", { count: "exact", head: true }).eq("data", f.data);
    setMedicaoOk((count ?? 0) >= cad.tanques.length);
  }, [f.data, cad.tanques.length]);
  useEffect(() => { verificarMedicao(); }, [verificarMedicao]);

  const conf = useMemo(() => conferirLitros(estado, dados), [estado, dados]);
  const alertasLitros = conf.filter((c) => c.alerta);
  const pend = useMemo(() => pendencias(estado, dados, medicaoOk), [estado, dados, medicaoOk]);

  async function salvar(): Promise<boolean> {
    const l = paraLinhas(estado, dados);
    if (l.erros.length) {
      setAviso({ tipo: "erro", txt: l.erros.join(" · ") });
      return false;
    }
    setSalvando(true);
    const sb = supabaseNavegador();
    try {
      const ups: [string, object[], string][] = [
        ["leituras_encerrante", l.encerrantes, "fechamento_id,bico_id"],
        ["relatorios_venda", l.relatorios, "fechamento_id,sistema"],
        ["vendas_combustivel", l.vendas, "fechamento_id,sistema,combustivel_id"],
        ["cupons_caixa", l.cupons, "fechamento_id,sistema"],
        ["relatorios_maquininha", l.relMaq, "fechamento_id,maquininha_id"],
        ["leituras_maquininha", l.leitMaq, "fechamento_id,maquininha_id,forma"],
        ["contagens_caixa", l.contagens, "fechamento_id,sistema"],
      ];
      for (const [t, rows, on] of ups) {
        if (!rows.length) continue;
        const { error } = await sb.from(t).upsert(rows, { onConflict: on });
        if (error) throw error;
      }
      // Listas: apaga e grava de novo
      for (const [t, rows] of [["pix_direto", l.pix], ["saidas_caixa", l.saidas], ["recebimentos_prazo", l.recebimentos]] as [string, object[]][]) {
        const { error: e1 } = await sb.from(t).delete().eq("fechamento_id", f.id);
        if (e1) throw e1;
        if (rows.length) {
          const { error: e2 } = await sb.from(t).insert(rows);
          if (e2) throw e2;
        }
      }
      const { error } = await sb.from("fechamentos").update({ observacao: estado.observacao || null, confirmou_leituras: estado.confirmouLeituras }).eq("id", f.id);
      if (error) throw error;
      pendenteLocal.current = false;
      try { localStorage.setItem(chaveLocal, JSON.stringify({ estado, pendente: false, em: new Date().toISOString() })); } catch { /* ok */ }
      setAviso({ tipo: "ok", txt: "Salvo." });
      return true;
    } catch (err) {
      const msg = (err as { message?: string })?.message ?? "";
      setAviso({
        tipo: "erro",
        txt: msg.includes("row-level security") || msg.includes("violates")
          ? "Este fechamento está travado ou algum valor é inválido. Se já foi enviado, só o Sidiney pode corrigir."
          : "Sem conexão: ficou guardado no celular. Tente salvar de novo quando a internet voltar.",
      });
      return false;
    } finally {
      setSalvando(false);
    }
  }

  async function ir(n: number) {
    if (n > passo) await salvar();
    setPasso(n);
    window.scrollTo({ top: 0 });
  }

  async function enviar() {
    setErrosEnvio([]);
    if (!(await salvar())) return;
    setSalvando(true);
    const { data, error } = await supabaseNavegador().rpc("enviar_fechamento", { p_id: f.id });
    setSalvando(false);
    if (error) { setErrosEnvio(["Não foi possível enviar. Confira a internet."]); return; }
    if (!data.ok) { setErrosEnvio(data.erros); return; }
    try { localStorage.removeItem(chaveLocal); } catch { /* ok */ }
    setEnviado(true);
  }

  // ---------- atalhos de alteração ----------
  const setEnc = (id: string, p: Partial<Estado["encerrantes"][string]>) => alterar((s) => ({ ...s, encerrantes: { ...s.encerrantes, [id]: { ...s.encerrantes[id], ...p } } }));
  const setRel = (sis: Sistema, p: Partial<Estado["relatorios"][Sistema]>) => alterar((s) => ({ ...s, relatorios: { ...s.relatorios, [sis]: { ...s.relatorios[sis], ...p } } }));
  const setVen = (k: string, p: Partial<Estado["vendas"][string]>) => alterar((s) => ({ ...s, vendas: { ...s.vendas, [k]: { ...s.vendas[k], ...p } } }));
  const setCup = (sis: Sistema, p: Partial<Estado["cupons"][Sistema]>) => alterar((s) => ({ ...s, cupons: { ...s.cupons, [sis]: { ...s.cupons[sis], ...p } } }));
  const setMaq = (id: string, p: Partial<Estado["maqs"][string]>) => alterar((s) => ({ ...s, maqs: { ...s.maqs, [id]: { ...s.maqs[id], ...p } } }));
  const setCont = (sis: Sistema, p: Partial<Estado["contagens"][Sistema]>) => alterar((s) => ({ ...s, contagens: { ...s.contagens, [sis]: { ...s.contagens[sis], ...p } } }));

  if (enviado) {
    return (
      <main className="mx-auto max-w-xl p-6 text-center">
        <div className="cartao space-y-4 py-10">
          <div className="text-5xl">✅</div>
          <h1 className="text-xl font-bold">Fechamento enviado</h1>
          <p className="text-zinc-600">{f.turno}º turno de {nomeDia(f.data)}. Agora só o Sidiney pode alterar.</p>
          <Link href={modo === "dono" ? `/dono/fechamentos/${f.id}` : "/caixa"} className="botao">Voltar ao início</Link>
        </div>
      </main>
    );
  }

  const conferenciaLitros = (
    <div className="cartao space-y-2">
      <p className="font-semibold">Conferência dos litros</p>
      {conf.map((c) => (
        <div key={c.combustivel} className={`rounded-lg p-2 text-sm ${c.encerrante === null ? "bg-zinc-50 text-zinc-500" : c.alerta ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>
          <p className="font-medium">{c.alerta ? "⚠️" : c.encerrante === null ? "…" : "✓"} {c.combustivel} ({c.bicos})</p>
          {c.encerrante === null ? (
            <p>Preencha os encerrantes (ou não há leitura anterior para comparar).</p>
          ) : (
            <p>Bicos: {fmtL(c.encerrante)} · Relatórios: {fmtL(c.vendido)}
              {c.alerta && <><br />Não bateu. Confira no mostrador ou no caderno a leitura de {c.bicos} e corrija, porque o erro mais comum é número anotado errado.</>}
            </p>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="pb-28">
      {/* Progresso */}
      <div className="sticky top-[56px] z-10 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-xl px-4 py-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">{passo}. {PASSOS[passo - 1]}</span>
            <span className="text-zinc-500">{passo} de 8</span>
          </div>
          <div className="mt-2 flex gap-1">
            {PASSOS.map((_, i) => (
              <button key={i} aria-label={PASSOS[i]} onClick={() => ir(i + 1)}
                className={`h-1.5 flex-1 rounded-full ${i + 1 === passo ? "bg-marca" : i + 1 < passo ? "bg-marca/40" : "bg-zinc-200"}`} />
            ))}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-xl space-y-4 p-4">
        {aviso && (
          <p className={`rounded-lg p-3 text-sm ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800" : aviso.tipo === "erro" ? "bg-rose-50 text-rose-700" : "bg-sky-50 text-sky-800"}`}>
            {aviso.txt}
          </p>
        )}
        {modo === "dono" && f.status !== "rascunho" && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Você está corrigindo como dono. Cada alteração fica registrada no histórico.</p>
        )}

        {passo === 1 && (
          <div className="cartao space-y-2">
            <p className="text-sm text-zinc-500">Data</p>
            <p className="text-lg font-semibold capitalize">{nomeDia(f.data)}</p>
            <p className="text-sm text-zinc-500">Turno</p>
            <p className="text-lg font-semibold">{f.turno}º turno</p>
            <p className="text-sm text-zinc-500">Funcionária</p>
            <p className="text-lg font-semibold">{nomeFuncionaria}</p>
            <p className="pt-2 text-sm text-zinc-500">Você pode parar a qualquer momento: o que já digitou fica guardado.</p>
          </div>
        )}

        {passo === 2 && (
          <>
            {cad.bicos.map((b) => {
              const ant = cad.anteriores.find((a) => a.bico_id === b.id);
              const comb = cad.combustiveis.find((c) => c.id === b.combustivel_id);
              return (
                <div key={b.id} className="cartao space-y-3">
                  <p className="font-semibold">{b.codigo} · {comb?.nome}</p>
                  <CampoNumero rotulo="Leitura final" sufixo="L" valor={estado.encerrantes[b.id].leitura} onChange={(v) => setEnc(b.id, { leitura: v })}
                    dica={ant ? <>Anterior: <b>{paraCampo(ant.leitura, 3)}</b> ({ant.turno}º turno de {ant.data.split("-").reverse().slice(0, 2).join("/")})</> : "Sem leitura anterior no sistema"} />
                  <details className="text-sm">
                    <summary className="cursor-pointer text-zinc-600">Teve aferição?</summary>
                    <div className="pt-2">
                      <CampoNumero rotulo="Litros tirados para teste e devolvidos ao tanque" sufixo="L" valor={estado.encerrantes[b.id].afericao} onChange={(v) => setEnc(b.id, { afericao: v })} />
                    </div>
                  </details>
                </div>
              );
            })}
          </>
        )}

        {passo === 3 && (
          <>
            {SISTEMAS.map((s) => (
              <div key={s} className="cartao space-y-3">
                <p className="font-semibold">Relatório de Vendas por Produtos — {NOME_SISTEMA[s]}</p>
                <FotoCampo pasta={pasta} rotulo="Print do relatório" valor={estado.relatorios[s].foto} onChange={(c) => setRel(s, { foto: c })}
                  ler={async (c) => {
                    const d = await lerFoto("relatorio_vendas", c, {
                      sistema: s === "posto" ? "posto (pista)" : "conveniência", turno: f.turno, data: f.data,
                      horario_turno: horarioTurno(f.data, f.turno, cad.feriados, cad.config.horario_troca_feriado),
                      combustiveis: cad.combustiveis.map((x) => ({ id: x.id, nome: x.nome, sigla: x.sigla })),
                    });
                    alterar((st) => {
                      const vendas = { ...st.vendas };
                      for (const v of d.combustiveis) {
                        const k = `${s}:${v.combustivel_id}`;
                        if (vendas[k]) vendas[k] = { litros: lido(v.litros, 3) ?? vendas[k].litros, valor: lido(v.valor) ?? vendas[k].valor };
                      }
                      return { ...st, vendas, relatorios: { ...st.relatorios, [s]: { ...st.relatorios[s], abrangencia: d.abrangencia, total: lido(d.total_geral) ?? st.relatorios[s].total } } };
                    });
                    return d.observacao;
                  }} />
                <div className="grid grid-cols-2 gap-2">
                  {(["turno", "dia"] as const).map((a) => (
                    <button key={a} type="button" onClick={() => setRel(s, { abrangencia: a })}
                      className={`rounded-lg border px-3 py-2 text-sm ${estado.relatorios[s].abrangencia === a ? "border-marca bg-marca-claro font-semibold text-marca" : "border-zinc-300"}`}>
                      {a === "turno" ? "Só do turno" : "Do dia inteiro"}
                    </button>
                  ))}
                </div>
                {cad.combustiveis.map((c) => (
                  <div key={c.id} className="grid grid-cols-2 gap-3">
                    <CampoNumero rotulo={`${c.nome} — litros`} sufixo="L" valor={estado.vendas[`${s}:${c.id}`].litros} onChange={(v) => setVen(`${s}:${c.id}`, { litros: v })} />
                    <CampoNumero rotulo="Valor" prefixo="R$" valor={estado.vendas[`${s}:${c.id}`].valor} onChange={(v) => setVen(`${s}:${c.id}`, { valor: v })} />
                  </div>
                ))}
                <CampoNumero rotulo="Total geral do relatório" prefixo="R$" valor={estado.relatorios[s].total} onChange={(v) => setRel(s, { total: v })} />
              </div>
            ))}
            {conferenciaLitros}
          </>
        )}

        {(passo === 4 || passo === 5) && (() => {
          const s: Sistema = passo === 4 ? "posto" : "conveniencia";
          return (
            <div className="cartao space-y-3">
              <p className="font-semibold">Cupom de fechamento do caixa — {NOME_SISTEMA[s]}</p>
              <FotoCampo pasta={pasta} rotulo="Foto do cupom" valor={estado.cupons[s].foto} onChange={(c) => setCup(s, { foto: c })}
                ler={async (c) => {
                  const d = await lerFoto("cupom_caixa", c, { sistema: s === "posto" ? "posto (pista)" : "conveniência", data: f.data });
                  const p: Record<string, string | undefined> = {};
                  for (const [k] of CAMPOS_CUPOM) p[k] = lido(d[k]);
                  setCup(s, semVazios(p));
                  return d.observacao;
                }} />
              <p className="text-sm text-zinc-500">Tire a foto do cupom e confira os valores (mesma ordem do papel).</p>
              {CAMPOS_CUPOM_CAIXA.map(([k, rot]) => (
                <CampoNumero key={k} rotulo={rot} prefixo="R$" valor={estado.cupons[s][k]} onChange={(v) => setCup(s, { [k]: v })} />
              ))}
              <p className="pt-2 font-semibold">Resumo financeiro</p>
              {CAMPOS_CUPOM_RESUMO.map(([k, rot]) => (
                <CampoNumero key={k} rotulo={rot} prefixo="R$" valor={estado.cupons[s][k]} onChange={(v) => setCup(s, { [k]: v })} />
              ))}
            </div>
          );
        })()}

        {passo === 6 && cad.maquininhas.map((m) => (
          <div key={m.id} className="cartao space-y-3">
            <p className="font-semibold">{m.nome}</p>
            <FotoCampo pasta={pasta} rotulo="Foto do relatório" valor={estado.maqs[m.id].foto} onChange={(c) => setMaq(m.id, { foto: c })}
              ler={async (c) => {
                const d = await lerFoto("maquininha", c, { nome: m.nome, formas: m.formas, data: f.data });
                alterar((st) => {
                  const atual = st.maqs[m.id];
                  const valores = { ...atual.valores };
                  for (const fm of m.formas) valores[fm] = lido(d.valores[fm]) ?? valores[fm];
                  return { ...st, maqs: { ...st.maqs, [m.id]: { ...atual, valores, de: d.periodo_de?.slice(0, 16) || atual.de, ate: d.periodo_ate?.slice(0, 16) || atual.ate } } };
                });
                return d.observacao;
              }} />
            {m.formas.map((fm) => (
              <CampoNumero key={fm} rotulo={NOME_FORMA[fm] ?? fm} prefixo="R$" valor={estado.maqs[m.id].valores[fm] ?? ""}
                onChange={(v) => setMaq(m.id, { valores: { ...estado.maqs[m.id].valores, [fm]: v } })} />
            ))}
            <p className="pt-1 text-sm font-medium text-zinc-700">Período impresso no relatório</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block"><span className="rotulo">De</span>
                <input type="datetime-local" className="campo" value={estado.maqs[m.id].de} onChange={(e) => setMaq(m.id, { de: e.target.value })} /></label>
              <label className="block"><span className="rotulo">Até</span>
                <input type="datetime-local" className="campo" value={estado.maqs[m.id].ate} onChange={(e) => setMaq(m.id, { ate: e.target.value })} /></label>
            </div>
          </div>
        ))}

        {passo === 7 && (
          <>
            {medicaoOk ? (
              <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">✓ A medição de hoje já foi lançada. Pode seguir, ou corrigir abaixo.</p>
            ) : f.turno === 1 ? (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Lance a régua que a equipe bateu hoje de manhã.</p>
            ) : (
              <p className="rounded-lg bg-zinc-100 p-3 text-sm text-zinc-700">A medição é feita de manhã. No 2º turno este passo é opcional.</p>
            )}
            <FormMedicao data={f.data} tanques={cad.tanques} aoSalvar={verificarMedicao} />
          </>
        )}

        {passo === 8 && (
          <>
            {SISTEMAS.map((s) => (
              <div key={s} className="cartao space-y-3">
                <p className="font-semibold">Dinheiro na gaveta — {NOME_SISTEMA[s]}</p>
                <CampoNumero rotulo="Dinheiro contado" prefixo="R$" valor={estado.contagens[s].dinheiro} onChange={(v) => setCont(s, { dinheiro: v })} />
                <CampoNumero rotulo="Cheques contados" prefixo="R$" valor={estado.contagens[s].cheques} onChange={(v) => setCont(s, { cheques: v })} />
                <CampoNumero rotulo="Envelope para o cofre" prefixo="R$" valor={estado.contagens[s].cofre} onChange={(v) => setCont(s, { cofre: v })} />
                <CampoNumero rotulo="Troco deixado" prefixo="R$" valor={estado.contagens[s].troco} onChange={(v) => setCont(s, { troco: v })} />
              </div>
            ))}

            <div className="cartao space-y-3">
              <p className="font-semibold">PIX pago direto na conta do CNPJ</p>
              <p className="text-sm text-zinc-500">Só o PIX que não passou pelas maquininhas.</p>
              {estado.pix.map((p, i) => (
                <div key={i} className="space-y-2 rounded-lg border border-zinc-200 p-3">
                  <div className="grid grid-cols-2 gap-3">
                    <CampoNumero rotulo="Valor" prefixo="R$" valor={p.valor} onChange={(v) => alterar((s) => ({ ...s, pix: s.pix.map((x, j) => j === i ? { ...x, valor: v } : x) }))} />
                    <label className="block"><span className="rotulo">Horário</span>
                      <input type="time" className="campo" value={p.horario} onChange={(e) => alterar((s) => ({ ...s, pix: s.pix.map((x, j) => j === i ? { ...x, horario: e.target.value } : x) }))} /></label>
                  </div>
                  <FotoCampo pasta={pasta} rotulo="Comprovante" valor={p.foto} onChange={(c) => alterar((s) => ({ ...s, pix: s.pix.map((x, j) => j === i ? { ...x, foto: c } : x) }))}
                    ler={async (c) => {
                      const d = await lerFoto("comprovante_pix", c, { data: f.data });
                      alterar((s) => ({ ...s, pix: s.pix.map((x, j) => j === i ? { ...x, valor: lido(d.valor) ?? x.valor, horario: d.horario?.slice(0, 5) || x.horario } : x) }));
                      return d.observacao;
                    }} />
                  <button type="button" className="text-sm text-rose-700 underline" onClick={() => alterar((s) => ({ ...s, pix: s.pix.filter((_, j) => j !== i) }))}>Remover</button>
                </div>
              ))}
              <button type="button" className="botao-sec w-full" onClick={() => alterar((s) => ({ ...s, pix: [...s.pix, { valor: "", horario: "", foto: null }] }))}>+ Adicionar PIX direto</button>
            </div>

            <div className="cartao space-y-3">
              <p className="font-semibold">Saídas de dinheiro do caixa</p>
              {estado.saidas.map((p, i) => {
                const set = (q: Partial<Estado["saidas"][number]>) => alterar((s) => ({ ...s, saidas: s.saidas.map((x, j) => j === i ? { ...x, ...q } : x) }));
                return (
                  <div key={i} className="space-y-2 rounded-lg border border-zinc-200 p-3">
                    <select className="campo" value={p.sistema} onChange={(e) => set({ sistema: e.target.value as Sistema })}>
                      {SISTEMAS.map((s) => <option key={s} value={s}>Caixa: {NOME_SISTEMA[s]}</option>)}
                    </select>
                    <CampoNumero rotulo="Valor" prefixo="R$" valor={p.valor} onChange={(v) => set({ valor: v })} />
                    <label className="block"><span className="rotulo">Motivo</span>
                      <input className="campo" placeholder="Ex.: água" value={p.motivo} onChange={(e) => set({ motivo: e.target.value })} /></label>
                    <FotoCampo pasta={pasta} rotulo="Foto do recibo (se tiver)" valor={p.foto} onChange={(c) => set({ foto: c })}
                      ler={async (c) => {
                        const d = await lerFoto("recibo", c, { data: f.data });
                        set(semVazios({ valor: lido(d.valor), motivo: d.motivo || undefined }));
                        return d.observacao;
                      }} />
                    <button type="button" className="text-sm text-rose-700 underline" onClick={() => alterar((s) => ({ ...s, saidas: s.saidas.filter((_, j) => j !== i) }))}>Remover</button>
                  </div>
                );
              })}
              <button type="button" className="botao-sec w-full" onClick={() => alterar((s) => ({ ...s, saidas: [...s.saidas, { sistema: "posto", valor: "", motivo: "", foto: null }] }))}>+ Adicionar saída</button>
            </div>

            <div className="cartao space-y-3">
              <p className="font-semibold">Recebimentos de conta a prazo</p>
              <datalist id="clientes">{cad.clientes.map((c) => <option key={c.id} value={c.nome} />)}</datalist>
              {estado.recebimentos.map((p, i) => {
                const set = (q: Partial<Estado["recebimentos"][number]>) => alterar((s) => ({ ...s, recebimentos: s.recebimentos.map((x, j) => j === i ? { ...x, ...q } : x) }));
                return (
                  <div key={i} className="space-y-2 rounded-lg border border-zinc-200 p-3">
                    <select className="campo" value={p.sistema} onChange={(e) => set({ sistema: e.target.value as Sistema })}>
                      {SISTEMAS.map((s) => <option key={s} value={s}>Caixa: {NOME_SISTEMA[s]}</option>)}
                    </select>
                    <label className="block"><span className="rotulo">Cliente</span>
                      <input className="campo" list="clientes" value={p.cliente} onChange={(e) => set({ cliente: e.target.value })} /></label>
                    <div className="grid grid-cols-2 gap-3">
                      <CampoNumero rotulo="Valor" prefixo="R$" valor={p.valor} onChange={(v) => set({ valor: v })} />
                      <label className="block"><span className="rotulo">Forma</span>
                        <select className="campo" value={p.forma} onChange={(e) => set({ forma: e.target.value as "dinheiro" })}>
                          <option value="dinheiro">Dinheiro</option><option value="cheque">Cheque</option><option value="pix">PIX</option>
                        </select></label>
                    </div>
                    <button type="button" className="text-sm text-rose-700 underline" onClick={() => alterar((s) => ({ ...s, recebimentos: s.recebimentos.filter((_, j) => j !== i) }))}>Remover</button>
                  </div>
                );
              })}
              <button type="button" className="botao-sec w-full" onClick={() => alterar((s) => ({ ...s, recebimentos: [...s.recebimentos, { sistema: "posto", cliente: "", valor: "", forma: "dinheiro" }] }))}>+ Adicionar recebimento</button>
            </div>

            <div className="cartao space-y-2">
              <label className="block"><span className="rotulo">Observação</span>
                <textarea className="campo min-h-24" value={estado.observacao} onChange={(e) => alterar((s) => ({ ...s, observacao: e.target.value }))} /></label>
            </div>

            {/* Revisão */}
            <div className="cartao space-y-3">
              <p className="titulo">Revisão</p>
              {pend.length === 0 ? (
                <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">✓ Tudo preenchido.</p>
              ) : (
                <ul className="space-y-1">
                  {pend.map((p, i) => (
                    <li key={i}>
                      <button type="button" className="w-full rounded-lg bg-rose-50 p-2 text-left text-sm text-rose-800" onClick={() => ir(p.passo)}>
                        {p.txt} <span className="underline">→ passo {p.passo}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {alertasLitros.length > 0 && (
                <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  <p>⚠️ Os litros de {alertasLitros.map((a) => a.combustivel).join(", ")} não bateram com os relatórios. Confira as leituras dos bicos no passo 2.</p>
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-1 h-5 w-5" checked={estado.confirmouLeituras} onChange={(e) => alterar((s) => ({ ...s, confirmouLeituras: e.target.checked }))} />
                    <span>Conferi e as leituras estão certas</span>
                  </label>
                </div>
              )}
              {errosEnvio.length > 0 && (
                <ul className="list-disc space-y-1 rounded-lg bg-rose-50 p-3 pl-7 text-sm text-rose-800">{errosEnvio.map((e, i) => <li key={i}>{e}</li>)}</ul>
              )}
              {modo === "funcionaria" || f.status === "rascunho" || f.status === "reaberto" ? (
                <button className="botao w-full" onClick={enviar}
                  disabled={salvando || pend.length > 0 || (alertasLitros.length > 0 && !estado.confirmouLeituras)}>
                  {salvando ? "Enviando..." : "Enviar fechamento"}
                </button>
              ) : (
                <button className="botao w-full" onClick={async () => { if (await salvar()) router.push(`/dono/fechamentos/${f.id}`); }} disabled={salvando}>
                  Salvar correções
                </button>
              )}
            </div>
          </>
        )}
      </main>

      {/* Navegação */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-xl gap-2 p-3">
          <button className="botao-sec flex-1" onClick={() => (passo > 1 ? ir(passo - 1) : router.push(modo === "dono" ? `/dono/fechamentos/${f.id}` : "/caixa"))}>
            {passo > 1 ? "Voltar" : "Sair"}
          </button>
          <button className="botao-sec" onClick={salvar} disabled={salvando}>{salvando ? "..." : "Salvar"}</button>
          {passo < 8 && <button className="botao flex-1" onClick={() => ir(passo + 1)} disabled={salvando}>Próximo</button>}
        </div>
      </nav>
    </div>
  );
}
