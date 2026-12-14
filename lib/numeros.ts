/** Converte o que a funcionária digitou ("1.249,50", "1249.5", "406,265") em número. Vazio vira null. */
export function lerNumero(txt: string | null | undefined): number | null {
  if (txt == null) return null;
  let s = String(txt).trim().replace(/\s|R\$/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Número do banco para o campo de texto (com vírgula). */
export function paraCampo(n: number | string | null | undefined, casas = 2): string {
  if (n == null || n === "") return "";
  const v = Number(n);
  if (!Number.isFinite(v)) return "";
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas, useGrouping: false });
}

export const reais = (n: number | string | null | undefined) =>
  n == null ? "—" : Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const litros = (n: number | string | null | undefined) =>
  n == null ? "—" : Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + " L";
