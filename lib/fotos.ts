"use client";
import { supabaseNavegador } from "@/lib/supabase/client";

/** Reduz a foto para no máximo 2400 px em JPEG 85%: uma foto de 4 MB vira ~500 KB. */
async function comprimir(arquivo: File): Promise<Blob> {
  if (!arquivo.type.startsWith("image/")) return arquivo;
  try {
    const img = await createImageBitmap(arquivo);
    const max = 2400; // legível para a IA ler cupons e visores
    const escala = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * escala);
    canvas.height = Math.round(img.height * escala);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    return blob ?? arquivo;
  } catch {
    return arquivo;
  }
}

export async function enviarFoto(pasta: string, arquivo: File): Promise<string> {
  const sb = supabaseNavegador();
  const blob = await comprimir(arquivo);
  const ext = blob.type === "application/pdf" ? "pdf" : blob.type === "image/jpeg" ? "jpg" : (arquivo.name.split(".").pop() || "bin");
  const caminho = `${pasta}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from("fotos").upload(caminho, blob, { contentType: blob.type || arquivo.type, upsert: false });
  if (error) throw new Error(error.message);
  return caminho;
}

const cacheUrls = new Map<string, { url: string; ate: number }>();

export async function urlDaFoto(caminho: string): Promise<string | null> {
  const c = cacheUrls.get(caminho);
  if (c && c.ate > Date.now()) return c.url;
  const { data } = await supabaseNavegador().storage.from("fotos").createSignedUrl(caminho, 3600);
  if (!data) return null;
  cacheUrls.set(caminho, { url: data.signedUrl, ate: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}
