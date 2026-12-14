"use client";
import { useEffect, useRef, useState } from "react";
import { enviarFoto, urlDaFoto } from "@/lib/fotos";

type Props = {
  pasta: string;
  valor: string | null | undefined;
  onChange: (caminho: string | null) => void;
  rotulo?: string;
  desabilitado?: boolean;
};

export default function FotoCampo({ pasta, valor, onChange, rotulo = "Foto", desabilitado }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let vivo = true;
    if (valor) urlDaFoto(valor).then((u) => vivo && setUrl(u));
    else setUrl(null);
    return () => { vivo = false; };
  }, [valor]);

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arq = e.target.files?.[0];
    e.target.value = "";
    if (!arq) return;
    setErro("");
    setEnviando(true);
    try {
      onChange(await enviarFoto(pasta, arq));
    } catch {
      setErro("Não foi possível enviar. Confira a internet e tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  const ehPdf = valor?.endsWith(".pdf");

  return (
    <div>
      <input ref={ref} type="file" accept="image/*,application/pdf" className="hidden" onChange={escolher} />
      {valor ? (
        <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2">
          <a href={url ?? undefined} target="_blank" rel="noreferrer" className="shrink-0">
            {ehPdf || !url ? (
              <div className="flex h-16 w-16 items-center justify-center rounded bg-white text-xs text-zinc-500">{ehPdf ? "PDF" : "..."}</div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={rotulo} className="h-16 w-16 rounded object-cover" />
            )}
          </a>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium text-emerald-800">✓ {rotulo} anexada</p>
            {!desabilitado && (
              <div className="mt-1 flex gap-3">
                <button type="button" className="text-marca underline" onClick={() => ref.current?.click()}>Trocar</button>
                <button type="button" className="text-rose-700 underline" onClick={() => onChange(null)}>Remover</button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <button type="button" disabled={desabilitado || enviando} onClick={() => ref.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-zinc-300 bg-white px-3 py-3 text-sm font-medium text-zinc-700 active:bg-zinc-100">
          {enviando ? "Enviando..." : <>📷 {rotulo}</>}
        </button>
      )}
      {erro && <p className="mt-1 text-sm text-rose-700">{erro}</p>}
    </div>
  );
}
