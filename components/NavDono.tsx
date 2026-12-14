"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  { href: "/dono", rotulo: "Painel" },
  { href: "/dono/fechamentos", rotulo: "Fechamentos" },
  { href: "/dono/cadastros", rotulo: "Cadastros" },
  { href: "/dono/funcionarias", rotulo: "Funcionárias" },
];

export default function NavDono() {
  const p = usePathname();
  if (p.endsWith("/editar")) return null;
  return (
    <nav className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-2">
        {ITENS.map((i) => {
          const ativo = i.href === "/dono" ? p === "/dono" : p.startsWith(i.href);
          return (
            <Link key={i.href} href={i.href}
              className={`whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium ${ativo ? "border-marca text-marca" : "border-transparent text-zinc-600"}`}>
              {i.rotulo}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
