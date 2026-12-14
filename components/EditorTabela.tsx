"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Campo = {
  k: string;
  rotulo: string;
  tipo?: "texto" | "numero" | "bool" | "select" | "lista" | "data";
  opcoes?: { v: string; r: string }[];
  largura?: string;
};

type Props = {
  titulo: string;
  tabela: string;
  chave?: string;
  campos: Campo[];
  linhas: Record<string, any>[];
  novo: Record<string, any>;
  podeApagar?: boolean;
  ajuda?: string;
};

/** Editor simples de cadastro: cada linha é um cartão com Salvar. */
export default function EditorTabela({ titulo, tabela, chave = "id", campos, linhas, novo, podeApagar, ajuda }: Props) {
  const router = useRouter();
  const [itens, setItens] = useState<Record<string, any>[]>(linhas.map((l) => ({ ...l, _novo: false, _chave: l[chave] })));
  const [msg, setMsg] = useState<string>("");

  const alt = (i: number, k: string, v: any) => setItens((s) => s.map((x, j) => (j === i ? { ...x, [k]: v, _sujo: true } : x)));

  async function salvar(i: number) {
    const { _novo, _sujo, _chave, ...reg } = itens[i];
    void _sujo;
    if (_novo && chave === "id") delete reg.id;
    for (const c of campos) if (c.tipo === "numero") reg[c.k] = reg[c.k] === "" || reg[c.k] == null ? null : Number(String(reg[c.k]).replace(",", "."));
    const sb = supabaseNavegador();
    const { data, error } = _novo
      ? await sb.from(tabela).insert(reg).select().single()
      : await sb.from(tabela).update(reg).eq(chave, _chave).select().single();
    if (error) { setMsg(`Erro: ${error.message}`); return; }
    setItens((s) => s.map((x, j) => (j === i ? { ...data, _novo: false, _sujo: false, _chave: data[chave] } : x)));
    setMsg("Salvo.");
    router.refresh();
  }

  async function apagar(i: number) {
    if (!itens[i]._novo) {
      const { error } = await supabaseNavegador().from(tabela).delete().eq(chave, itens[i]._chave);
      if (error) { setMsg(`Não foi possível apagar (pode estar em uso). Desative em vez de apagar.`); return; }
    }
    setItens((s) => s.filter((_, j) => j !== i));
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="titulo">{titulo}</h2>
        {ajuda && <p className="text-sm text-zinc-500">{ajuda}</p>}
      </div>
      {itens.map((it, i) => (
        <div key={it._chave ?? `n${i}`} className="cartao space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {campos.map((c) => (
              <label key={c.k} className={`block ${c.largura ?? ""}`}>
                <span className="rotulo">{c.rotulo}</span>
                {c.tipo === "bool" ? (
                  <input type="checkbox" className="h-6 w-6" checked={!!it[c.k]} onChange={(e) => alt(i, c.k, e.target.checked)} />
                ) : c.tipo === "select" ? (
                  <select className="campo" value={it[c.k] ?? ""} onChange={(e) => alt(i, c.k, e.target.value || null)}>
                    <option value="">—</option>
                    {c.opcoes?.map((o) => <option key={o.v} value={o.v}>{o.r}</option>)}
                  </select>
                ) : c.tipo === "lista" ? (
                  <div className="flex flex-wrap gap-2">
                    {c.opcoes?.map((o) => {
                      const on = (it[c.k] ?? []).includes(o.v);
                      return (
                        <button key={o.v} type="button" onClick={() => alt(i, c.k, on ? it[c.k].filter((x: string) => x !== o.v) : [...(it[c.k] ?? []), o.v])}
                          className={`rounded-full px-3 py-1 text-sm ${on ? "bg-marca text-white" : "bg-zinc-100 text-zinc-700"}`}>{o.r}</button>
                      );
                    })}
                  </div>
                ) : (
                  <input className="campo" type={c.tipo === "data" ? "date" : "text"} inputMode={c.tipo === "numero" ? "decimal" : undefined}
                    value={it[c.k] ?? ""} onChange={(e) => alt(i, c.k, e.target.value)} />
                )}
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="botao py-2 text-sm" onClick={() => salvar(i)} disabled={!it._sujo && !it._novo}>Salvar</button>
            {(podeApagar || it._novo) && <button className="botao-sec py-2 text-sm text-rose-700" onClick={() => apagar(i)}>Apagar</button>}
          </div>
        </div>
      ))}
      <button className="botao-sec w-full" onClick={() => setItens((s) => [...s, { ...novo, _novo: true, _sujo: true }])}>+ Adicionar</button>
      {msg && <p className="text-sm text-zinc-600">{msg}</p>}
    </section>
  );
}
