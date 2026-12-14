"use server";
import { revalidatePath } from "next/cache";
import { exigirPerfil } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { emailDoLogin } from "@/lib/login";

export type Resultado = { ok: boolean; msg: string } | null;

export async function criarFuncionaria(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("dono");
  const nome = String(form.get("nome") ?? "").trim();
  const login = String(form.get("login") ?? "").trim().toLowerCase();
  const senha = String(form.get("senha") ?? "");
  const papel = form.get("papel") === "dono" ? "dono" : "funcionaria";
  if (!nome || !/^[a-z0-9._-]{3,}$/.test(login)) return { ok: false, msg: "Preencha o nome e um usuário com pelo menos 3 letras, sem espaço nem acento." };
  if (senha.length < 6) return { ok: false, msg: "A senha precisa ter pelo menos 6 caracteres." };

  const admin = supabaseAdmin();
  const { data, error } = await admin.auth.admin.createUser({ email: emailDoLogin(login), password: senha, email_confirm: true });
  if (error || !data.user) return { ok: false, msg: error?.message.includes("already") ? "Esse usuário já existe." : `Erro: ${error?.message}` };
  const { error: e2 } = await admin.from("perfis").insert({ id: data.user.id, nome, login, papel });
  if (e2) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, msg: `Erro: ${e2.message}` };
  }
  revalidatePath("/dono/funcionarias");
  return { ok: true, msg: `${nome} criada. Usuário: ${login}` };
}

export async function trocarSenha(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("dono");
  const senha = String(form.get("senha") ?? "");
  if (senha.length < 6) return { ok: false, msg: "Mínimo 6 caracteres." };
  const { error } = await supabaseAdmin().auth.admin.updateUserById(id, { password: senha });
  return error ? { ok: false, msg: error.message } : { ok: true, msg: "Senha trocada." };
}

export async function alternarAtivo(id: string, ativo: boolean) {
  const { perfil } = await exigirPerfil("dono");
  if (id === perfil.id) return;
  const admin = supabaseAdmin();
  await admin.from("perfis").update({ ativo }).eq("id", id);
  // Bloqueia também o login (encerra o acesso mesmo com sessão aberta no celular)
  await admin.auth.admin.updateUserById(id, { ban_duration: ativo ? "none" : "876000h" });
  revalidatePath("/dono/funcionarias");
}
