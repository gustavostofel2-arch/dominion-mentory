import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { notificarTodos } from "@/lib/notificar";
import { rotuloEm } from "@/lib/lembretes";

export type DadosEvento = {
  id?: string;
  titulo: string;
  descricao: string;
  inicio: string; // ISO
  fim: string | null;
  link: string | null;
  linkTexto?: string | null;
  postId?: string | null;
  autor: string;
};

export const quandoBR = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", " às");

export function limparCalendario() {
  revalidateTag("eventos");
  revalidatePath("/painel", "layout");
}

/** Cria ou atualiza um evento (por id, ou pela postagem de origem). Devolve o id. */
export async function gravarEvento(e: DadosEvento): Promise<string> {
  const db = supabaseAdmin();
  const campos: Record<string, unknown> = { titulo: e.titulo, descricao: e.descricao, inicio: e.inicio, fim: e.fim, link: e.link, link_texto: e.link ? e.linkTexto || null : null };
  let id = e.id;
  if (!id && e.postId) {
    const { data } = await db.from("eventos").select("id").eq("post_id", e.postId).maybeSingle();
    id = (data as { id: string } | null)?.id;
  }
  // etapa 11 ainda não rodou no banco: grava sem o nome do botão
  const semTexto = () => {
    const { link_texto: _x, ...resto } = campos;
    void _x;
    return resto;
  };
  if (id) {
    let r = await db.from("eventos").update(campos).eq("id", id);
    if (r.error && /link_texto/i.test(r.error.message)) r = await db.from("eventos").update(semTexto()).eq("id", id);
    if (r.error) throw new Error(r.error.message);
    return id;
  }
  const nova = { post_id: e.postId ?? null, autor_email: e.autor };
  let r = await db.from("eventos").insert({ ...campos, ...nova }).select("id").single();
  if (r.error && /link_texto/i.test(r.error.message)) r = await db.from("eventos").insert({ ...semTexto(), ...nova }).select("id").single();
  if (r.error || !r.data) throw new Error(r.error?.message ?? "falha ao criar evento");
  return (r.data as { id: string }).id;
}

/** Cancela os lembretes ainda pendentes deste evento. */
export async function cancelarLembretes(eventoId: string) {
  try {
    await supabaseAdmin()
      .from("agenda")
      .update({ status: "cancelada", concluido_em: new Date().toISOString(), resultado: "Evento mudou ou foi apagado." })
      .eq("opcoes->>evento_id", eventoId)
      .eq("status", "pendente");
  } catch {
    // sem a etapa 6, não há lembretes para cancelar
  }
}

/** Agenda um aviso de lembrete (sino + push) antes do evento. Devolve false se o horário já passou. */
export async function criarLembrete(eventoId: string, titulo: string, inicio: string, minutosAntes: number, autor: string): Promise<boolean> {
  if (!minutosAntes) return false;
  // o verificador roda de 5 em 5 minutos: arredonda para o múltiplo de 5 anterior, para o aviso nunca chegar atrasado
  const bruto = new Date(inicio).getTime() - minutosAntes * 60000;
  const quando = new Date(Math.floor(bruto / 300_000) * 300_000);
  if (quando.getTime() < Date.now() + 60_000) return false;
  const hora = new Date(inicio).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const { error } = await supabaseAdmin().from("agenda").insert({
    tipo: "notificacao",
    titulo: `⏰ Começa ${rotuloEm(minutosAntes)}: ${titulo}`.slice(0, 120),
    texto: `Às ${hora}. Toque para ver no calendário.`.slice(0, 180),
    link: `/painel/calendario?evento=${eventoId}`,
    enviar_em: quando.toISOString(),
    opcoes: { evento_id: eventoId },
    autor_email: autor,
  });
  return !error;
}

/** Avisa a comunidade (sino + push) que há um evento novo. */
export async function avisarEvento(titulo: string, inicio: string, autor: string, link = "/painel/calendario") {
  try {
    await notificarTodos({ tipo: "manual", titulo: `📅 ${titulo}`.slice(0, 120), texto: quandoBR(inicio).slice(0, 180), link, autorEmail: autor });
  } catch {
    // o aviso é um extra: o evento já foi salvo
  }
}
