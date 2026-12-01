import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { acharEmail, acharEvento, aplicarAcesso, classificarEvento } from "@/lib/lastlink";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const igual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Recebe os avisos da Last Link (compra aprovada, cancelamento, reembolso...) e ativa ou desativa o e-mail do mentorado.
 * A URL leva um segredo (?token=...), que só você e a Last Link conhecem. Tudo que chega fica registrado em
 * Admin → Acessos, inclusive o que não foi reconhecido, para ajustarmos sem adivinhar.
 */
export async function POST(request: Request) {
  const segredo = process.env.LASTLINK_WEBHOOK_TOKEN;
  if (!segredo) return NextResponse.json({ ok: false, erro: "Webhook não configurado." }, { status: 503 });

  const url = new URL(request.url);
  const recebido =
    url.searchParams.get("token") ??
    request.headers.get("x-lastlink-token") ??
    request.headers.get("x-webhook-token") ??
    (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!recebido || !igual(recebido, segredo)) return NextResponse.json({ ok: false }, { status: 401 });

  let corpo: unknown = null;
  try {
    const texto = await request.text();
    if (texto.length > 500_000) return NextResponse.json({ ok: false, erro: "Corpo grande demais." }, { status: 413 });
    corpo = texto ? JSON.parse(texto) : null;
  } catch {
    return NextResponse.json({ ok: false, erro: "JSON inválido." }, { status: 400 });
  }

  const db = supabaseAdmin();
  const evento = acharEvento(corpo);
  const alvo = acharEmail(corpo);
  const acao = classificarEvento(evento);

  let acaoFeita = "ignorado";
  let detalhe = "";
  try {
    if (!alvo) {
      detalhe = "Não achei e-mail no aviso.";
    } else if (acao === "ignorar") {
      detalhe = evento ? `Evento “${evento}” não reconhecido: nada foi alterado.` : "Aviso sem nome de evento: nada foi alterado.";
    } else {
      const r = await aplicarAcesso(alvo.email, acao, alvo.nome);
      acaoFeita = r.resultado.startsWith("É admin") || r.resultado.startsWith("E-mail não estava") ? "ignorado" : acao === "ativar" ? "ativou" : "desativou";
      detalhe = r.resultado;
    }
  } catch (e) {
    acaoFeita = "erro";
    detalhe = ((e as { message?: string })?.message ?? "erro").slice(0, 200);
  }

  try {
    await db.from("webhook_eventos").insert({ origem: "lastlink", evento: evento || null, email: alvo?.email ?? null, acao: acaoFeita, detalhe, payload: corpo });
  } catch {
    // o registro é só para acompanhamento
  }

  // 200 mesmo quando ignoramos: a Last Link não precisa reenviar. Só erro nosso devolve 500 (ela tenta de novo).
  return NextResponse.json({ ok: acaoFeita !== "erro", acao: acaoFeita }, { status: acaoFeita === "erro" ? 500 : 200 });
}

export async function GET() {
  return NextResponse.json({ ok: true, mensagem: "Endpoint da Last Link ativo. Envie um POST." });
}
