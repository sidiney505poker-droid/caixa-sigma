import { exigirPerfil } from "@/lib/supabase/server";
import Topo from "@/components/Topo";
import MedicaoHoje from "@/components/MedicaoHoje";
import type { Tanque } from "@/lib/tipos";

export default async function Medicao() {
  const { sb, perfil } = await exigirPerfil();
  const { data: tanques } = await sb.from("tanques").select("*").eq("ativo", true).order("ordem");
  return (
    <>
      <Topo nome={perfil.nome} titulo="Medição dos tanques" voltar="/caixa" />
      <main className="mx-auto max-w-xl p-4 pb-16">
        <MedicaoHoje tanques={(tanques ?? []) as Tanque[]} />
      </main>
    </>
  );
}
