# Caixa Sigma: fechamento de caixa do Auto Posto Sigma

App web instalável no celular (PWA) em Next.js + Supabase. Esta é a **etapa 1** da especificação:
login com dois papéis, cadastros, o fechamento da funcionária em 8 passos com fotos, e a área do dono para revisar, aprovar, reabrir e corrigir.

## Colocar no ar (uma vez, cerca de 30 minutos)

### 1. Supabase (banco, login e fotos)
1. Crie uma conta em https://supabase.com e um projeto novo (região **South America (São Paulo)**). Guarde a senha do banco.
2. No menu **SQL Editor**, cole e rode, **nesta ordem**, o conteúdo de cada arquivo:
   - `supabase/migrations/0001_tabelas.sql`
   - `supabase/migrations/0002_acesso.sql`
   - `supabase/migrations/0003_funcoes.sql`
   - `supabase/seed.sql` (bicos B1–B7, 3 combustíveis, 3 tanques, 3 maquininhas e tolerâncias iniciais)
3. Em **Authentication > Sign In / Providers > Email**, desligue **"Allow new users to sign up"** (só o dono cria acessos) e desligue **"Confirm email"**.
4. Em **Project Settings > API**, copie: *Project URL*, *anon public key* e *service_role key*.

### 2. Vercel (hospedagem)
1. Suba esta pasta para um repositório no GitHub (privado).
2. Em https://vercel.com, **Add New > Project**, escolha o repositório.
3. Em **Environment Variables**, cadastre as 3 variáveis do `.env.example`:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
4. **Deploy**. A Vercel dá um endereço tipo `caixa-sigma.vercel.app`.

### 3. Criar o seu acesso de dono
No computador, dentro desta pasta:
```bash
cp .env.example .env.local      # e preencha com as 3 chaves
npm install
npm run criar-dono -- sidiney "Sidiney" SuaSenhaForte
```
Depois entre no app com o usuário `sidiney`. Em **Funcionárias**, crie o acesso de cada caixa (usuário simples, como `ana`, e uma senha).

### 4. Instalar no celular
Abra o endereço da Vercel no celular. **Android (Chrome):** menu ⋮ > *Instalar app*. **iPhone (Safari):** compartilhar > *Adicionar à Tela de Início*.

## Leitura automática das fotos (IA)

Cada foto do fechamento (mostrador do bico, relatório de vendas, cupom do caixa, maquininha, medição do tanque, comprovante de PIX e recibo) é lida pelo Claude, da Anthropic, que preenche os campos daquele bloco. A funcionária só confere e corrige. Os campos continuam editáveis, e as conferências (litros x encerrante, leitura menor que a anterior) pegam erros de leitura.

Para ligar:
1. Crie uma conta em https://platform.claude.com, vá em **Billing** e compre créditos (mínimo US$ 5).
2. Em **API Keys**, crie uma chave e copie.
3. Na Vercel, em **Environment Variables**, adicione `ANTHROPIC_API_KEY` (tipo **Secret**) com essa chave e publique de novo.

Custo aproximado: cerca de US$ 0,01 por foto. Um fechamento com ~13 fotos sai por US$ 0,10 a 0,15. Sem a chave, o app funciona normalmente com digitação manual.

## O que já funciona

**Funcionária**
- Login próprio; o app sugere data e turno pelo dia e hora (seg a sáb 2 turnos, domingo caixa único, feriados conforme o cadastro) e avisa se o turno não existe.
- Passo a passo de 8 telas: abertura, encerrantes (com a leitura anterior ao lado e aferição), relatórios de vendas do posto e da conveniência (só do turno ou do dia inteiro), cupom do posto, cupom da conveniência, 3 maquininhas com período impresso, medição dos tanques, e dinheiro/PIX direto/saídas/recebimentos a prazo com revisão e envio.
- Foto ou print em cada passo, reduzida no próprio celular (cerca de 250 KB cada).
- Rascunho: tudo que ela digita fica guardado no celular na hora e vai para o sistema a cada "Próximo"/"Salvar". Se a internet cair, nada se perde.
- Conferência de litros na hora (encerrantes x relatórios, com etanol somando posto + conveniência e descontando o 1º turno quando o relatório é do dia inteiro). Fora da tolerância, ela precisa conferir a foto ou marcar "conferi e está certo"; o dono vê essa marcação.
- Bloqueia o envio com campo ou foto faltando, valor negativo ou encerrante menor que o anterior. A validação roda **no banco**, não só na tela.
- Depois de enviado, fica travado para ela.
- Tela própria de medição dos tanques (régua da manhã).

**Dono**
- Lista de fechamentos com filtro por status (para revisar, em andamento, reabertos, aprovados).
- Detalhe de cada fechamento com todos os valores e fotos, aprovar, reabrir para a funcionária, ou corrigir você mesmo, com **histórico de quem alterou o quê e quando**.
- Cadastros: tolerâncias, bicos, tanques, combustíveis, maquininhas (e formas de pagamento de cada uma), feriados (1 ou 2 turnos), clientes a prazo.
- Funcionárias: criar acesso, trocar senha, desativar (bloqueia o login na hora).

**Segurança:** a separação entre funcionária e dono está nas regras do próprio banco (Row Level Security). A funcionária não lê fechamentos de outras pessoas, nem o histórico, nem altera cadastros, nem envia fotos para fechamentos alheios, mesmo que tente por fora da tela. Isso foi testado em Postgres com os cenários de envio, travamento e acesso cruzado.

## Diferenças em relação ao documento
- `anexos` virou um campo de foto em cada tabela (`foto_path`), mais simples de consultar.
- Novas tabelas `relatorios_venda` (total geral, abrangência e print de cada relatório), `relatorios_maquininha` (período e foto de cada maquininha) e `contagens_caixa` (dinheiro contado, envelope e troco de cada caixa). O dinheiro é contado **por caixa** (posto e conveniência); se for uma gaveta só, é fácil juntar.
- Horário da troca de turno em feriado com 2 turnos: deixei **13h30** como padrão, editável em Cadastros > Tolerâncias (é uma das perguntas em aberto).

## Próximas etapas (do documento)
2. Conferências automáticas (as 7) e painel do dono com o resumo do dia.
3. Despesas, entradas e saídas, compras, descargas de combustível.
4. Importação do XLS dos relatórios, relatórios do mês e exportação para planilha.
5. Avisos e conferência com o que caiu na conta.

Para continuar no Claude Code: abra esta pasta e peça "faça a etapa 2 da especificação", entregando o documento da especificação junto.

## Estrutura
```
app/login                     login
app/caixa                     início da funcionária, medição e o passo a passo
app/dono                      fechamentos, cadastros, funcionárias
components/PassoAPasso.tsx    as 8 telas do fechamento
lib/estadoFechamento.ts       estado, conversão, pendências e conferência de litros
lib/turnos.ts                 regras de turno
supabase/migrations           tabelas, regras de acesso e funções (enviar_fechamento etc.)
```
