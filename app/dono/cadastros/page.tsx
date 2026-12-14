import Link from "next/link";
import { exigirPerfil } from "@/lib/supabase/server";
import EditorTabela from "@/components/EditorTabela";
import { NOME_FORMA } from "@/lib/tipos";

const ABAS = [
  ["config", "Tolerâncias"], ["bicos", "Bicos"], ["tanques", "Tanques"], ["combustiveis", "Combustíveis"],
  ["maquininhas", "Maquininhas"], ["feriados", "Feriados"], ["clientes", "Clientes a prazo"],
];

export default async function Cadastros({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba = "config" } = await searchParams;
  const { sb } = await exigirPerfil("dono");
  const [comb, tanq, bicos, maqs, fer, cli, conf] = await Promise.all([
    sb.from("combustiveis").select("*").order("ordem"),
    sb.from("tanques").select("*").order("ordem"),
    sb.from("bicos").select("*").order("ordem"),
    sb.from("maquininhas").select("*").order("ordem"),
    sb.from("feriados").select("*").order("data"),
    sb.from("clientes_prazo").select("*").order("nome"),
    sb.from("configuracoes").select("*"),
  ]);
  const opComb = (comb.data ?? []).map((c) => ({ v: c.id, r: c.nome }));
  const opTanq = (tanq.data ?? []).map((t) => ({ v: t.id, r: t.nome }));

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4 pb-16">
      <div className="flex gap-2 overflow-x-auto">
        {ABAS.map(([k, r]) => (
          <Link key={k} href={`/dono/cadastros?aba=${k}`}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${aba === k ? "bg-marca text-white" : "bg-white text-zinc-700 ring-1 ring-zinc-200"}`}>{r}</Link>
        ))}
      </div>

      {aba === "config" && (
        <EditorTabela key="config" titulo="Tolerâncias" tabela="configuracoes" linhas={conf.data ?? []} novo={{ id: 1 }} chave="id"
          ajuda="Diferenças até esses limites ficam amarelas; acima, vermelhas. A de litros também é usada para avisar a funcionária na hora."
          campos={[
            { k: "tolerancia_litros", rotulo: "Encerrante x relatório (litros por turno)", tipo: "numero" },
            { k: "tolerancia_estoque_litros", rotulo: "Estoque pela régua (litros)", tipo: "numero" },
            { k: "tolerancia_reais", rotulo: "Diferença em dinheiro (R$)", tipo: "numero" },
            { k: "estoque_minimo_litros", rotulo: "Alerta de tanque abaixo de (litros)", tipo: "numero" },
            { k: "horario_troca_feriado", rotulo: "Troca de turno em feriado (hh:mm)" },
          ]} />
      )}
      {aba === "bicos" && (
        <EditorTabela key="bicos" titulo="Bicos" tabela="bicos" linhas={bicos.data ?? []} novo={{ codigo: "", ativo: true, ordem: 0 }}
          campos={[
            { k: "codigo", rotulo: "Código" }, { k: "combustivel_id", rotulo: "Combustível", tipo: "select", opcoes: opComb },
            { k: "tanque_id", rotulo: "Tanque", tipo: "select", opcoes: opTanq }, { k: "ordem", rotulo: "Ordem", tipo: "numero" },
            { k: "ativo", rotulo: "Ativo", tipo: "bool" },
          ]} />
      )}
      {aba === "tanques" && (
        <EditorTabela key="tanques" titulo="Tanques" tabela="tanques" linhas={tanq.data ?? []} novo={{ nome: "", ativo: true, ordem: 0 }}
          campos={[
            { k: "nome", rotulo: "Nome" }, { k: "combustivel_id", rotulo: "Combustível", tipo: "select", opcoes: opComb },
            { k: "capacidade_litros", rotulo: "Capacidade (L)", tipo: "numero" }, { k: "ordem", rotulo: "Ordem", tipo: "numero" },
            { k: "ativo", rotulo: "Ativo", tipo: "bool" },
          ]} />
      )}
      {aba === "combustiveis" && (
        <EditorTabela key="comb" titulo="Combustíveis" tabela="combustiveis" linhas={comb.data ?? []} novo={{ nome: "", sigla: "", ativo: true, ordem: 0 }}
          campos={[
            { k: "nome", rotulo: "Nome" }, { k: "sigla", rotulo: "Sigla" }, { k: "ordem", rotulo: "Ordem", tipo: "numero" },
            { k: "ativo", rotulo: "Ativo", tipo: "bool" },
          ]} />
      )}
      {aba === "maquininhas" && (
        <EditorTabela key="maqs" titulo="Maquininhas" tabela="maquininhas" linhas={maqs.data ?? []} novo={{ nome: "", operadora: "", formas: ["credito", "debito", "pix"], ativa: true, ordem: 0 }}
          campos={[
            { k: "nome", rotulo: "Nome" }, { k: "operadora", rotulo: "Operadora" }, { k: "ordem", rotulo: "Ordem", tipo: "numero" },
            { k: "formas", rotulo: "Formas de pagamento", tipo: "lista", largura: "col-span-2 sm:col-span-3", opcoes: Object.entries(NOME_FORMA).map(([v, r]) => ({ v, r })) },
            { k: "ativa", rotulo: "Ativa", tipo: "bool" },
          ]} />
      )}
      {aba === "feriados" && (
        <EditorTabela key="fer" titulo="Feriados" tabela="feriados" chave="data" podeApagar linhas={fer.data ?? []} novo={{ data: "", turnos: 1 }}
          ajuda="Feriado segue o horário do domingo. Marque 2 turnos quando as funcionárias forem revezar."
          campos={[
            { k: "data", rotulo: "Data", tipo: "data" }, { k: "descricao", rotulo: "Descrição" },
            { k: "turnos", rotulo: "Turnos", tipo: "select", opcoes: [{ v: "1", r: "1 (caixa único)" }, { v: "2", r: "2 turnos" }] },
          ]} />
      )}
      {aba === "clientes" && (
        <EditorTabela key="cli" titulo="Clientes a prazo" tabela="clientes_prazo" linhas={cli.data ?? []} novo={{ nome: "", ativo: true }}
          campos={[{ k: "nome", rotulo: "Nome" }, { k: "telefone", rotulo: "Telefone" }, { k: "ativo", rotulo: "Ativo", tipo: "bool" }]} />
      )}
    </main>
  );
}
