import { notFound } from "next/navigation";
import { exigirPerfil } from "@/lib/supabase/server";
import { carregarFechamento } from "@/lib/carregarFechamento";
import PassoAPasso from "@/components/PassoAPasso";

export default async function EditarFechamento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await exigirPerfil("dono");
  const dados = await carregarFechamento(sb, id);
  if (!dados) notFound();
  const { data: func } = await sb.from("perfis").select("nome").eq("id", dados.fechamento.funcionaria_id).single();
  return <PassoAPasso dados={dados} nomeFuncionaria={func?.nome ?? ""} modo="dono" />;
}
