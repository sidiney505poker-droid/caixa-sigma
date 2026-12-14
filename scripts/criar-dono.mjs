// Cria o primeiro acesso de dono.
// Uso: node --env-file=.env.local scripts/criar-dono.mjs sidiney "Sidiney" SENHA
import { createClient } from "@supabase/supabase-js";

const [login, nome, senha] = process.argv.slice(2);
if (!login || !nome || !senha) {
  console.log('Uso: node --env-file=.env.local scripts/criar-dono.mjs <usuario> "<Nome>" <senha>');
  process.exit(1);
}
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const email = login.includes("@") ? login : `${login.toLowerCase()}@caixa-sigma.app`;
const { data, error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
if (error) { console.error("Erro ao criar login:", error.message); process.exit(1); }
const { error: e2 } = await sb.from("perfis").insert({ id: data.user.id, nome, login: login.toLowerCase(), papel: "dono" });
if (e2) { console.error("Erro ao criar perfil:", e2.message); process.exit(1); }
console.log(`Dono criado. Entre no app com o usuário "${login}".`);
