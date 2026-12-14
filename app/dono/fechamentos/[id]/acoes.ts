"use server";
import { revalidatePath } from "next/cache";
import { exigirPerfil } from "@/lib/supabase/server";

export async function aprovar(id: string) {
  const { sb, perfil } = await exigirPerfil("dono");
  await sb.from("fechamentos").update({ status: "aprovado", aprovado_em: new Date().toISOString(), aprovado_por: perfil.id }).eq("id", id);
  revalidatePath(`/dono/fechamentos/${id}`);
}

export async function reabrir(id: string) {
  const { sb } = await exigirPerfil("dono");
  await sb.from("fechamentos").update({ status: "reaberto", aprovado_em: null, aprovado_por: null }).eq("id", id);
  revalidatePath(`/dono/fechamentos/${id}`);
}
