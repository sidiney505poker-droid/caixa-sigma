"use client";
import { lerNumero } from "@/lib/numeros";

type Props = {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  sufixo?: string;
  prefixo?: string;
  dica?: React.ReactNode;
  desabilitado?: boolean;
};

/** Campo numérico com teclado decimal no celular. Aceita vírgula. */
export default function CampoNumero({ rotulo, valor, onChange, sufixo, prefixo, dica, desabilitado }: Props) {
  const n = lerNumero(valor);
  const invalido = valor !== "" && (n === null || Number.isNaN(n) || n < 0);
  return (
    <label className="block">
      <span className="rotulo">{rotulo}</span>
      <div className="relative">
        {prefixo && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400">{prefixo}</span>}
        <input
          className={`campo ${prefixo ? "pl-10" : ""} ${sufixo ? "pr-10" : ""} ${invalido ? "border-rose-400 bg-rose-50" : ""}`}
          inputMode="decimal"
          value={valor}
          disabled={desabilitado}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,-]/g, ""))}
        />
        {sufixo && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400">{sufixo}</span>}
      </div>
      {invalido && <span className="mt-1 block text-xs text-rose-700">Valor inválido (não pode ser negativo)</span>}
      {dica && <span className="mt-1 block text-xs text-zinc-500">{dica}</span>}
    </label>
  );
}
