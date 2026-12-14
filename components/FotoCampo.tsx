"use client";
import { useEffect, useRef, useState } from "react";
import { enviarFoto, urlDaFoto } from "@/lib/fotos";

type Props = {
  pasta: string;
  valor: string | null | undefined;
  onChange: (caminho: string | null) => void;
  rotulo?: string;
  desabilitado?: boolean;
  /** Se informado, depois de enviar a foto o app pede à IA para ler os valores. */
  ler?: (caminho: string) => Promise<string | void>;
};

type EstadoLeitura = { tipo: "lendo" } | { tipo: "ok"; obs?: string } | { tipo: "erro"; msg: string } | null;

export default function FotoCampo({ pasta, valor, onChange, rotulo = "Foto", desabilitado, ler }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [leitura, setLeitura] = useState<EstadoLeitura>(null);

  useEffect(() => {
    let vivo = true;
    if (valor) urlDaFoto(valor).then((u) => vivo && setUrl(u));
    else setUrl(null);
    return () => { vivo = false; };
  }, [valor]);

  async function executarLeitura(caminho: string) {
    if (!ler) return;
    setLeitura({ tipo: "lendo" });
    try {
      const obs = await ler(caminho);
      setLeitura({ tipo: "ok", obs: obs || undefined });
    } catch (e) {
      setLeitura({ tipo: "erro", msg: (e as Error).message });
    }
  }

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arq = e.target.files?.[0];
    e.target.value = "";
    if (!arq) return;
    setErro("");
    setLeitura(null);
    setEnviando(true);
    try {
      const caminho = await enviarFoto(pasta, arq);
      onChange(caminho);
      setEnviando(false);
      await executarLeitura(caminho);
    } catch {
      setErro("Não foi possível enviar. Confira a internet e tente de novo.");
      setEnviando(false);
    }
  }

  const ehPdf = valor?.endsWith(".pdf");

  return (
    <div className="space-y-2">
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
            <p className="font-medium text-emerald-800">✓ {rotulo}</p>
            {!desabilitado && (
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                <button type="button" className="text-marca underline" onClick={() => ref.current?.click()}>Trocar</button>
                {ler && leitura?.tipo !== "lendo" && (
                  <button type="button" className="text-marca underline" onClick={() => executarLeitura(valor)}>Ler de novo</button>
                )}
                <button type="button" className="text-rose-700 underline" onClick={() => { onChange(null); setLeitura(null); }}>Remover</button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <button type="button" disabled={desabilitado || enviando} onClick={() => ref.current?.click()}
          className={`flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed px-3 py-4 text-base font-semibold active:bg-zinc-100 ${ler ? "border-marca/50 bg-marca-claro text-marca" : "border-zinc-300 bg-white text-zinc-700"}`}>
          {enviando ? "Enviando..." : <>📷 {rotulo}{ler && <span className="text-xs font-normal">· preenche sozinho</span>}</>}
        </button>
      )}
      {leitura?.tipo === "lendo" && (
        <p className="flex items-center gap-2 rounded-lg bg-sky-50 p-2 text-sm text-sky-800">
          <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-sky-300 border-t-sky-700" /> Lendo a foto...
        </p>
      )}
      {leitura?.tipo === "ok" && (
        <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
          🤖 Valores preenchidos pela foto. <b>Confira</b> antes de seguir.{leitura.obs && <><br />Atenção: {leitura.obs}</>}
        </p>
      )}
      {leitura?.tipo === "erro" && (
        <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">Não consegui ler a foto ({leitura.msg}). Digite os valores ou tire outra foto mais nítida.</p>
      )}
      {erro && <p className="text-sm text-rose-700">{erro}</p>}
    </div>
  );
}
