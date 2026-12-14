// As funcionárias entram com um usuário simples ("ana"). Por baixo, o Supabase exige e-mail,
// então o app transforma "ana" em "ana@caixa-sigma.app". Quem digitar um e-mail de verdade entra com ele.
export const DOMINIO_LOGIN = "caixa-sigma.app";

export function emailDoLogin(usuario: string) {
  const u = usuario.trim().toLowerCase();
  return u.includes("@") ? u : `${u}@${DOMINIO_LOGIN}`;
}
