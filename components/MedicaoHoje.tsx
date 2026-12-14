"use client";
import { useEffect, useState } from "react";
import FormMedicao from "./FormMedicao";
import { dataISO, nomeDia } from "@/lib/turnos";
import type { Tanque } from "@/lib/tipos";

export default function MedicaoHoje({ tanques }: { tanques: Tanque[] }) {
  const [data, setData] = useState("");
  useEffect(() => setData(dataISO(new Date())), []);
  if (!data) return null;
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="rotulo">Data da medição</span>
        <input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} />
        <span className="mt-1 block text-xs capitalize text-zinc-500">{nomeDia(data)}</span>
      </label>
      <FormMedicao key={data} data={data} tanques={tanques} />
    </div>
  );
}
