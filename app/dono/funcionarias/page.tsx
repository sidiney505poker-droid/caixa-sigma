import { exigirPerfil, type Perfil } from "@/lib/supabase/server";
import { alternarAtivo } from "./acoes";
import { FormNova, FormSenha } from "./Formularios";

export default async function Funcionarias() {
  const { sb, perfil: eu } = await exigirPerfil("dono");
  const { data } = await sb.from("perfis").select("*").order("ativo", { ascending: false }).order("nome");
  const pessoas = (data ?? []) as Perfil[];
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4 pb-16">
      <FormNova />
      <h2 className="titulo">Acessos</h2>
      {pessoas.map((p) => (
        <div key={p.id} className={`cartao space-y-3 ${p.ativo ? "" : "opacity-60"}`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold">{p.nome} {p.papel === "dono" && <span className="text-xs text-marca">· dono</span>}</p>
              <p className="text-sm text-zinc-500">usuário: {p.login} {p.ativo ? "" : "· desativada"}</p>
            </div>
            {p.id !== eu.id && (
              <form action={alternarAtivo.bind(null, p.id, !p.ativo)}>
                <button className="botao-sec py-2 text-sm">{p.ativo ? "Desativar" : "Reativar"}</button>
              </form>
            )}
          </div>
          <FormSenha id={p.id} />
        </div>
      ))}
    </main>
  );
}
