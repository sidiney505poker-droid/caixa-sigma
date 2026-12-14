import Link from "next/link";
import { sair } from "@/app/acoes";

export default function Topo({ nome, titulo, voltar }: { nome: string; titulo: string; voltar?: string }) {
  return (
    <header className="sticky top-0 z-20 bg-marca text-white shadow">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
        {voltar ? (
          <Link href={voltar} className="-ml-1 rounded p-1 text-xl leading-none" aria-label="Voltar">‹</Link>
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 font-bold text-acento">Σ</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">{titulo}</p>
          <p className="truncate text-xs text-white/70">{nome}</p>
        </div>
        <form action={sair}>
          <button className="rounded-lg bg-white/15 px-3 py-1.5 text-sm">Sair</button>
        </form>
      </div>
    </header>
  );
}
