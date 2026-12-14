import { NextResponse } from "next/server";
import { supabaseServidor } from "@/lib/supabase/server";
import { montarPedido, SISTEMA_IA } from "@/lib/leitura/instrucoes";
import type { TipoLeitura } from "@/lib/leitura/tipos";

export const maxDuration = 60;

const TIPOS: TipoLeitura[] = ["encerrante", "relatorio_vendas", "cupom_caixa", "maquininha", "medicao", "comprovante_pix", "recibo"];

/** Recebe o caminho de uma foto já enviada, pede à IA para ler e devolve os campos. */
export async function POST(req: Request) {
  const chave = process.env.ANTHROPIC_API_KEY;
  if (!chave) return NextResponse.json({ erro: "Leitura automática não configurada" }, { status: 503 });

  const sb = await supabaseServidor();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Sem login" }, { status: 401 });

  const { tipo, caminho, contexto } = await req.json();
  if (!TIPOS.includes(tipo) || typeof caminho !== "string") return NextResponse.json({ erro: "Pedido inválido" }, { status: 400 });

  // Baixa com o login do usuário: as regras do banco garantem que ele só lê fotos que pode ver
  const { data: arquivo, error } = await sb.storage.from("fotos").download(caminho);
  if (error || !arquivo) return NextResponse.json({ erro: "Foto não encontrada" }, { status: 404 });

  const base64 = Buffer.from(await arquivo.arrayBuffer()).toString("base64");
  const ehPdf = caminho.endsWith(".pdf") || arquivo.type === "application/pdf";
  const midia = ehPdf
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } }
    : { type: "image", source: { type: "base64", media_type: arquivo.type?.startsWith("image/") ? arquivo.type : "image/jpeg", data: base64 } };

  const { instrucao, schema } = montarPedido(tipo, contexto);

  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": chave, "anthropic-version": "2026-10-21" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 1500,
      system: SISTEMA_IA,
      messages: [{ role: "user", content: [midia, { type: "text", text: instrucao }] }],
      output_config: { format: { type: "json_schema", schema } },
    }),
  });

  if (!resp.ok) {
    console.error("Erro na leitura por IA", resp.status, await resp.text());
    return NextResponse.json({ erro: resp.status === 401 ? "Chave da IA inválida" : "A leitura falhou, tente de novo" }, { status: 502 });
  }
  const corpo = await resp.json();
  const texto = corpo.content?.find((b: { type: string }) => b.type === "text")?.text;
  try {
    return NextResponse.json({ dados: JSON.parse(texto) });
  } catch {
    return NextResponse.json({ erro: "Não consegui entender a foto" }, { status: 502 });
  }
}
