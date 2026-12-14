import { redirect } from "next/navigation";
import { exigirPerfil } from "@/lib/supabase/server";

export default async function Inicio() {
  const { perfil } = await exigirPerfil();
  redirect(perfil.papel === "dono" ? "/dono" : "/caixa");
}
