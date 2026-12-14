import type { Apuracao } from "@/lib/apuracao";
import { textoDiferenca } from "@/lib/apuracao";
import { reais } from "@/lib/numeros";

const L = (v: number | null) =>
  v == null ? "—" : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 })} L`;

/** Resumo simplificado: litros por combustível, totais, formas de pagamento e diferenças bomba x sistema. */
export default function ResumoApuracao({ a, tolerancia, titulo }: { a: Apuracao; tolerancia: number; titulo: string }) {
  const formas: [string, number][] = [
    ["Dinheiro", a.formas.dinheiro],
    ["PIX", a.formas.pix],
    ["Cartão crédito", a.formas.credito],
    ["Cartão débito", a.formas.debito],
    ["Vale alimentação", a.formas.vale],
    ["Crediário (a prazo)", a.formas.crediario],
  ];
  const diferencas = a.combustiveis.map((c) => ({ c, d: textoDiferenca(c.diferenca, tolerancia) })).filter((x) => x.d.alerta);

  return (
    <section className="cartao space-y-4">
      <p className="titulo">{titulo}</p>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-marca-claro p-3">
          <p className="text-xs text-zinc-600">Litros vendidos</p>
          <p className="text-xl font-bold text-marca">{L(a.litrosBombas)}</p>
        </div>
        <div className="rounded-lg bg-marca-claro p-3">
          <p className="text-xs text-zinc-600">Faturamento (posto + conveniência)</p>
          <p className="text-xl font-bold text-marca">{reais(a.faturamento.total)}</p>
        </div>
      </div>

      {diferencas.length > 0 && (
        <div className="space-y-1 rounded-lg bg-rose-50 p-3 text-sm">
          <p className="font-semibold text-rose-800">⚠️ Diferença entre bombas e sistema</p>
          {diferencas.map(({ c, d }) => (
            <p key={c.id} className={d.cor}><b>{c.nome}:</b> {d.txt} no sistema</p>
          ))}
          <p className="text-xs text-zinc-600">"Faltou" = o sistema registrou menos do que saiu da bomba. Normalmente é combustível lançado errado pelo frentista (ex.: gasolina lançada como etanol).</p>
        </div>
      )}

      <div>
        <p className="mb-1 font-semibold">Por combustível</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-zinc-500">
              <tr><th className="py-1">Produto</th><th className="text-right">Bombas</th><th className="text-right">Sistema</th><th className="text-right">Diferença</th><th className="text-right">Valor</th></tr>
            </thead>
            <tbody>
              {a.combustiveis.map((c) => {
                const d = textoDiferenca(c.diferenca, tolerancia);
                return (
                  <tr key={c.id} className="border-t border-zinc-100">
                    <td className="py-1.5">{c.nome}</td>
                    <td className="text-right font-medium">{L(c.bombas)}</td>
                    <td className="text-right">{L(c.sistema)}</td>
                    <td className={`text-right ${d.cor}`}>{d.txt}</td>
                    <td className="text-right">{reais(c.valor)}</td>
                  </tr>
                );
              })}
              <tr className="border-t border-zinc-300 font-semibold">
                <td className="py-1.5">Total</td>
                <td className="text-right">{L(a.litrosBombas)}</td>
                <td className="text-right">{L(a.litrosSistema)}</td>
                <td />
                <td className="text-right">{reais(a.valorCombustivel)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {a.semLeituraAnterior && <p className="mt-1 text-xs text-zinc-500">Algum bico não tinha leitura anterior (primeiro fechamento no app): os litros das bombas desse turno ficam de fora.</p>}
      </div>

      <div>
        <p className="mb-1 font-semibold">Formas de pagamento</p>
        {formas.map(([r, v]) => (
          <div key={r} className="flex justify-between border-t border-zinc-100 py-1.5 text-sm first:border-0">
            <span className="text-zinc-600">{r}</span><span className="font-medium">{reais(v)}</span>
          </div>
        ))}
        <div className="flex justify-between border-t border-zinc-300 py-1.5 text-sm font-semibold">
          <span>Total recebido</span><span>{reais(a.formas.total)}</span>
        </div>
        <p className="text-xs text-zinc-500">Posto {reais(a.faturamento.posto)} · Conveniência {reais(a.faturamento.conveniencia)}</p>
      </div>
    </section>
  );
}
