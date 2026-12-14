import { notFound, redirect } from "next/navigation";
import { exigirPerfil } from "@/lib/supabase/server";
import { carregarFechamento } from "@/lib/carregarFechamento";
import Topo from "@/components/Topo";
import PassoAPasso from "@/components/PassoAPasso";

export default async function Fechamento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, perfil } = await exigirPerfil();
  if (perfil.papel === "dono") redirect(`/dono/fechamentos/${id}`);
  const dados = await carregarFechamento(sb, id);
  if (!dados) notFound();
  if (dados.fechamento.status === "enviado" || dados.fechamento.status === "aprovado") redirect("/caixa");
  return (
    <>
      <Topo nome={perfil.nome} titulo={`Fechamento · ${dados.fechamento.turno}º turno`} voltar="/caixa" />
      <PassoAPasso dados={dados} nomeFuncionaria={perfil.nome} modo="funcionaria" />
    </>
  );
}
