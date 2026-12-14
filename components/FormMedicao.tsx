"use client";
import { useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { lerNumero, paraCampo } from "@/lib/numeros";
import type { Tanque } from "@/lib/tipos";
import { lerFoto } from "@/lib/leitura/ler";
import CampoNumero from "./CampoNumero";
import FotoCampo from "./FotoCampo";

type Linha = { regua: string; litros: string; existente: boolean };

/** Medição da régua da manhã: UMA foto com todos os tanques; a IA preenche régua e litros de cada um. */
export default function FormMedicao({ data, tanques, aoSalvar }: { data: string; tanques: Tanque[]; aoSalvar?: () => void }) {
  const [linhas, setLinhas] = useState<Record<string, Linha>>({});
  const [foto, setFoto] = useState<string | null>(null);
  const [carregado, setCarregado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; txt: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    supabaseNavegador().from("medicoes_tanque").select("*").eq("data", data).then(({ data: rows }) => {
      const m: Record<string, Linha> = {};
      for (const t of tanques) {
        const r = rows?.find((x: { tanque_id: string }) => x.tanque_id === t.id);
        m[t.id] = { regua: paraCampo(r?.regua_cm, 1), litros: paraCampo(r?.litros, 0), existente: !!r };
      }
      setFoto(rows?.find((x: { foto_path: string | null }) => x.foto_path)?.foto_path ?? null);
      setLinhas(m);
      setCarregado(true);
    });
  }, [data, tanques]);

  const alt = (id: string, p: Partial<Linha>) => setLinhas((s) => ({ ...s, [id]: { ...s[id], ...p } }));

  async function salvar() {
    setMsg(null);
    if (!foto) { setMsg({ ok: false, txt: "Tire a foto da medição." }); return; }
    const registros = [];
    for (const t of tanques) {
      const l = linhas[t.id];
      const regua = lerNumero(l.regua), lt = lerNumero(l.litros);
      if (regua === null || lt === null || Number.isNaN(regua) || Number.isNaN(lt) || regua < 0 || lt < 0) {
        setMsg({ ok: false, txt: `${t.nome}: preencha régua e litros.` });
        return;
      }
      registros.push({ data, tanque_id: t.id, regua_cm: regua, litros: lt, foto_path: foto });
    }
    setSalvando(true);
    const { error } = await supabaseNavegador().from("medicoes_tanque").upsert(registros, { onConflict: "data,tanque_id" });
    setSalvando(false);
    if (error) setMsg({ ok: false, txt: "Não foi possível salvar. Se outra pessoa já lançou a medição de hoje, peça ao Sidiney para corrigir." });
    else {
      setMsg({ ok: true, txt: "Medição salva." });
      setLinhas((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { ...v, existente: true }])));
      aoSalvar?.();
    }
  }

  if (!carregado) return <p className="text-sm text-zinc-500">Carregando...</p>;

  return (
    <div className="space-y-4">
      <div className="cartao space-y-3">
        <p className="font-semibold">Foto da medição (todos os tanques)</p>
        <FotoCampo pasta={`medicoes/${data}`} rotulo="Foto da medição" valor={foto} onChange={setFoto}
          ler={async (c) => {
            const d = await lerFoto("medicao", c, { tanques: tanques.map((t) => ({ id: t.id, nome: t.nome })) });
            for (const x of d.tanques) {
              alt(x.tanque_id, {
                ...(x.regua_cm != null ? { regua: paraCampo(x.regua_cm, 1) } : {}),
                ...(x.litros != null ? { litros: paraCampo(x.litros, 0) } : {}),
              });
            }
            return d.observacao;
          }} />
        {tanques.map((t) => (
          <div key={t.id} className="border-t border-zinc-100 pt-3">
            <p className="mb-2 font-medium">{t.nome} {linhas[t.id].existente && <span className="text-xs font-normal text-emerald-700">· já lançada</span>}</p>
            <div className="grid grid-cols-2 gap-3">
              <CampoNumero rotulo="Régua" sufixo="cm" valor={linhas[t.id].regua} onChange={(v) => alt(t.id, { regua: v })} />
              <CampoNumero rotulo="Estoque" sufixo="L" valor={linhas[t.id].litros} onChange={(v) => alt(t.id, { litros: v })} />
            </div>
          </div>
        ))}
      </div>
      {msg && <p className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>{msg.txt}</p>}
      <button type="button" className="botao w-full" onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar medição"}</button>
    </div>
  );
}
