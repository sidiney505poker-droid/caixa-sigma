"use client";
import { useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { lerNumero, paraCampo } from "@/lib/numeros";
import type { Tanque } from "@/lib/tipos";
import CampoNumero from "./CampoNumero";
import FotoCampo from "./FotoCampo";
import { lerFoto } from "@/lib/leitura/ler";

type Linha = { regua: string; litros: string; foto: string | null; existente: boolean };

/** Lança a régua da manhã de cada tanque e salva direto na tabela medicoes_tanque. */
export default function FormMedicao({ data, tanques, aoSalvar }: { data: string; tanques: Tanque[]; aoSalvar?: () => void }) {
  const [linhas, setLinhas] = useState<Record<string, Linha>>({});
  const [carregado, setCarregado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; txt: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const sb = supabaseNavegador();
    sb.from("medicoes_tanque").select("*").eq("data", data).then(({ data: rows }) => {
      const m: Record<string, Linha> = {};
      for (const t of tanques) {
        const r = rows?.find((x: { tanque_id: string }) => x.tanque_id === t.id);
        m[t.id] = { regua: paraCampo(r?.regua_cm, 1), litros: paraCampo(r?.litros, 0), foto: r?.foto_path ?? null, existente: !!r };
      }
      setLinhas(m);
      setCarregado(true);
    });
  }, [data, tanques]);

  const alt = (id: string, p: Partial<Linha>) => setLinhas((s) => ({ ...s, [id]: { ...s[id], ...p } }));

  async function salvar() {
    setMsg(null);
    const registros = [];
    for (const t of tanques) {
      const l = linhas[t.id];
      const regua = lerNumero(l.regua), lt = lerNumero(l.litros);
      if (regua === null && lt === null && !l.foto) continue;
      if (regua === null || lt === null || Number.isNaN(regua) || Number.isNaN(lt) || regua < 0 || lt < 0) {
        setMsg({ ok: false, txt: `${t.nome}: preencha régua e litros com números válidos.` });
        return;
      }
      if (!l.foto) {
        setMsg({ ok: false, txt: `${t.nome}: falta a foto da medição.` });
        return;
      }
      registros.push({ data, tanque_id: t.id, regua_cm: regua, litros: lt, foto_path: l.foto });
    }
    if (!registros.length) {
      setMsg({ ok: false, txt: "Nada para salvar." });
      return;
    }
    setSalvando(true);
    const { error } = await supabaseNavegador().from("medicoes_tanque").upsert(registros, { onConflict: "data,tanque_id" });
    setSalvando(false);
    if (error) setMsg({ ok: false, txt: "Não foi possível salvar. Se outra pessoa já lançou a medição de hoje, peça ao Sidiney para corrigir." });
    else {
      setMsg({ ok: true, txt: "Medição salva." });
      aoSalvar?.();
    }
  }

  if (!carregado) return <p className="text-sm text-zinc-500">Carregando...</p>;

  return (
    <div className="space-y-4">
      {tanques.map((t) => (
        <div key={t.id} className="cartao space-y-3">
          <p className="font-semibold">{t.nome} {linhas[t.id].existente && <span className="text-xs font-normal text-emerald-700">· já lançada</span>}</p>
          <FotoCampo pasta={`medicoes/${data}`} rotulo="Foto ou print da medição" valor={linhas[t.id].foto} onChange={(c) => alt(t.id, { foto: c })}
            ler={async (c) => {
              const d = await lerFoto("medicao", c, { tanque: t.nome });
              alt(t.id, { ...(d.regua_cm != null ? { regua: paraCampo(d.regua_cm, 1) } : {}), ...(d.litros != null ? { litros: paraCampo(d.litros, 0) } : {}) });
              return d.observacao;
            }} />
          <div className="grid grid-cols-2 gap-3">
            <CampoNumero rotulo="Régua" sufixo="cm" valor={linhas[t.id].regua} onChange={(v) => alt(t.id, { regua: v })} />
            <CampoNumero rotulo="Estoque" sufixo="L" valor={linhas[t.id].litros} onChange={(v) => alt(t.id, { litros: v })} />
          </div>
        </div>
      ))}
      {msg && <p className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>{msg.txt}</p>}
      <button type="button" className="botao w-full" onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar medição"}</button>
    </div>
  );
}
