// Regras de turno do Auto Posto Sigma
// Seg a sáb: 2 turnos (6h-14h e 14h-22h). Domingo: 1 turno (7h-20h).
// Feriado: horário de domingo, com 1 ou 2 turnos (cadastrado pelo dono).

export type Feriado = { data: string; turnos: number; descricao?: string | null };

export function dataISO(d: Date) {
  const z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function deISO(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
}

/** Quantos turnos existem nesse dia. */
export function turnosDoDia(iso: string, feriados: Feriado[]): number {
  const f = feriados.find((x) => x.data === iso);
  if (f) return f.turnos;
  return deISO(iso).getDay() === 0 ? 1 : 2;
}

export function horarioTurno(iso: string, turno: number, feriados: Feriado[], trocaFeriado = "13:30"): string {
  const f = feriados.find((x) => x.data === iso);
  const domingo = deISO(iso).getDay() === 0;
  if (f || domingo) {
    if (turnosDoDia(iso, feriados) === 1) return "7h às 20h (caixa único)";
    return turno === 1 ? `7h às ${trocaFeriado.slice(0, 5)}` : `${trocaFeriado.slice(0, 5)} às 20h`;
  }
  return turno === 1 ? "6h às 14h" : "14h às 22h";
}

/** Sugere data e turno pelo dia e hora do celular. */
export function sugerirTurno(agora: Date, feriados: Feriado[], trocaFeriado = "13:30") {
  const iso = dataISO(agora);
  const qtd = turnosDoDia(iso, feriados);
  if (qtd === 1) return { data: iso, turno: 1 };
  const feriado = feriados.some((x) => x.data === iso);
  const [h, m] = (feriado ? trocaFeriado : "14:00").split(":").map(Number);
  const minutos = agora.getHours() * 60 + agora.getMinutes();
  return { data: iso, turno: minutos < h * 60 + m ? 1 : 2 };
}

export const nomeDia = (iso: string) =>
  deISO(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });

export const dataCurta = (iso: string) => deISO(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", weekday: "short" });
