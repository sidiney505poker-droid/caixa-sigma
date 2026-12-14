"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { emailDoLogin } from "@/lib/login";

function Formulario() {
  const router = useRouter();
  const params = useSearchParams();
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(params.get("erro") === "inativo" ? "Seu acesso está desativado. Fale com o Sidiney." : "");
  const [carregando, setCarregando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setCarregando(true);
    const sb = supabaseNavegador();
    const { error } = await sb.auth.signInWithPassword({ email: emailDoLogin(usuario), password: senha });
    setCarregando(false);
    if (error) {
      setErro("Usuário ou senha incorretos.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <form onSubmit={entrar} className="cartao space-y-4">
      <div>
        <label className="rotulo" htmlFor="u">Usuário</label>
        <input id="u" className="campo" autoCapitalize="none" autoCorrect="off" autoComplete="username"
          value={usuario} onChange={(e) => setUsuario(e.target.value)} required />
      </div>
      <div>
        <label className="rotulo" htmlFor="s">Senha</label>
        <input id="s" type="password" className="campo" autoComplete="current-password"
          value={senha} onChange={(e) => setSenha(e.target.value)} required />
      </div>
      {erro && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{erro}</p>}
      <button className="botao w-full" disabled={carregando}>{carregando ? "Entrando..." : "Entrar"}</button>
    </form>
  );
}

export default function Login() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-marca text-3xl font-bold text-acento">Σ</div>
        <h1 className="text-2xl font-bold">Caixa Sigma</h1>
        <p className="text-sm text-zinc-500">Auto Posto Sigma</p>
      </div>
      <Suspense>
        <Formulario />
      </Suspense>
    </main>
  );
}
