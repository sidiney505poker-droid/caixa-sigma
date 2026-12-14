"use client";
import type { ContextoLeitura, ResultadoLeitura, TipoLeitura } from "./tipos";

export async function lerFoto<T extends TipoLeitura>(tipo: T, caminho: string, contexto: ContextoLeitura[T]): Promise<ResultadoLeitura[T]> {
  const r = await fetch("/api/ler-foto", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tipo, caminho, contexto }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.dados) throw new Error(j.erro || "A leitura falhou");
  return j.dados;
}
