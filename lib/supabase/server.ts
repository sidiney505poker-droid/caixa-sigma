import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export async function supabaseServidor() {
  const loja = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => loja.getAll(),
        setAll: (lista) => {
          try {
            lista.forEach(({ name, value, options }) => loja.set(name, value, options));
          } catch {
            // chamado de um Server Component: o middleware cuida de renovar a sessão
          }
        },
      },
    },
  );
}

export type Perfil = { id: string; nome: string; login: string; papel: "funcionaria" | "dono"; ativo: boolean };

/** Usuário logado + perfil. Redireciona para o login se não houver sessão ou se o perfil estiver inativo. */
export async function exigirPerfil(papel?: "dono") {
  const sb = await supabaseServidor();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: perfil } = await sb.from("perfis").select("*").eq("id", user.id).single<Perfil>();
  if (!perfil || !perfil.ativo) redirect("/login?erro=inativo");
  if (papel === "dono" && perfil.papel !== "dono") redirect("/");
  return { sb, perfil };
}
