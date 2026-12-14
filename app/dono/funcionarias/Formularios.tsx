"use client";
import { useActionState } from "react";
import { criarFuncionaria, trocarSenha, type Resultado } from "./acoes";

const Msg = ({ r }: { r: Resultado }) =>
  r ? <p className={`rounded-lg p-2 text-sm ${r.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>{r.msg}</p> : null;

export function FormNova() {
  const [r, acao, pend] = useActionState(criarFuncionaria, null);
  return (
    <form action={acao} className="cartao space-y-3">
      <h2 className="titulo">Novo acesso</h2>
      <label className="block"><span className="rotulo">Nome</span><input name="nome" className="campo" required /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="rotulo">Usuário</span><input name="login" className="campo" autoCapitalize="none" placeholder="ex.: ana" required /></label>
        <label className="block"><span className="rotulo">Senha</span><input name="senha" className="campo" type="text" minLength={6} required /></label>
      </div>
      <label className="block"><span className="rotulo">Papel</span>
        <select name="papel" className="campo"><option value="funcionaria">Funcionária (caixa)</option><option value="dono">Dono</option></select></label>
      <Msg r={r} />
      <button className="botao w-full" disabled={pend}>{pend ? "Criando..." : "Criar acesso"}</button>
    </form>
  );
}

export function FormSenha({ id }: { id: string }) {
  const [r, acao, pend] = useActionState(trocarSenha.bind(null, id), null);
  return (
    <form action={acao} className="space-y-2">
      <div className="flex gap-2">
        <input name="senha" className="campo py-2" placeholder="Nova senha" minLength={6} required />
        <button className="botao-sec whitespace-nowrap py-2 text-sm" disabled={pend}>Trocar senha</button>
      </div>
      <Msg r={r} />
    </form>
  );
}
