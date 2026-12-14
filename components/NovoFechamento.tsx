"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";
import { sugerirTurno, turnosDoDia, horarioTurno, nomeDia, type Feriado } from "@/lib/turnos";

export default function NovoFechamento({ funcionariaId, feriados, trocaFeriado }: { funcionariaId: string; feriados: Feriado[]; trocaFeriado: string }) {
  const router = useRouter();
  const [data, setData] = useState("");
  const [turno, setTurno] = useState(1);
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);

  useEffect(() => {
    const s = sugerirTurno(new Date(), feriados, trocaFeriado);
    setData(s.data);
    setTurno(s.turno);
  }, [feriados, trocaFeriado]);

  if (!data) return null;
  const qtd = turnosDoDia(data, feriados);
  const turnoInexistente = turno > qtd;

  async function criar() {
    setErro("");
    setCriando(true);
    const sb = supabaseNavegador();
    const { data: novo, error } = await sb.from("fechamentos")
      .insert({ data, turno, funcionaria_id: funcionariaId, status: "rascunho" })
      .select("id").single();
    setCriando(false);
    if (error) {
      setErro(error.code === "23505"
        ? "Já existe um fechamento para esse dia e turno. Se for seu, ele aparece em \"Continuar\"; se não, fale com o Sidiney."
        : "Não foi possível criar. Confira a internet.");
      return;
    }
    router.push(`/caixa/${novo.id}`);
  }

  return (
    <section className="cartao space-y-4">
      <h2 className="titulo">Novo fechamento</h2>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="rotulo">Data</span>
          <input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <label className="block">
          <span className="rotulo">Turno</span>
          <select className="campo" value={turno} onChange={(e) => setTurno(Number(e.target.value))}>
            <option value={1}>1º turno</option>
            <option value={2}>2º turno</option>
          </select>
        </label>
      </div>
      <p className="text-sm capitalize text-zinc-600">
        {nomeDia(data)} · {qtd === 1 ? "caixa único" : `${qtd} turnos`}
        {!turnoInexistente && <> · {horarioTurno(data, turno, feriados, trocaFeriado)}</>}
      </p>
      {turnoInexistente && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Atenção: nesse dia só existe 1 turno (caixa único). Confira a data e o turno.
        </p>
      )}
      {erro && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{erro}</p>}
      <button className="botao w-full" onClick={criar} disabled={criando}>
        {criando ? "Criando..." : "Começar fechamento"}
      </button>
    </section>
  );
}
