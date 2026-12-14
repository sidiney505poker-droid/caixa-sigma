import { exigirPerfil } from "@/lib/supabase/server";
import Topo from "@/components/Topo";
import NavDono from "@/components/NavDono";

export default async function LayoutDono({ children }: { children: React.ReactNode }) {
  const { perfil } = await exigirPerfil("dono");
  return (
    <>
      <Topo nome={perfil.nome} titulo="Área do dono" />
      <NavDono />
      {children}
    </>
  );
}
