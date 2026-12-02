"use server";

import { exigirAdmin } from "@/lib/admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { urlSegura } from "@/lib/blocos";
import { paraIso } from "@/lib/eventos";
import { limparLembretes } from "@/lib/lembretes";
import { avisarEvento, cancelarLembretes, criarLembrete, gravarEvento, limparCalendario } from "@/lib/eventos-admin";

export type EntradaEvento = {
  id?: string;
  titulo: string;
  descricao: string;
  dia: string; // 2026-12-04
  hora: string; // 20:00
  horaFim?: string;
  link: string;
  linkTexto?: string;
  notificar: boolean;
  lembretes: number[]; // minutos antes do início (até 4)
};

type Resp = { ok: true; aviso?: string } | { ok: false; erro: string };

/** Cria ou edita um evento do calendário (só admin). */
export async function salvarEvento(e: EntradaEvento): Promise<Resp> {
  const email = await exigirAdmin();
  const titulo = String(e.titulo ?? "").trim().slice(0, 140);
  if (!titulo) return { ok: false, erro: "Escreva o título do evento." };
  const inicio = paraIso(e.dia, e.hora);
  if (!inicio) return { ok: false, erro: "Escolha o dia e o horário do evento." };
  let fim: string | null = null;
  if (e.horaFim) {
    fim = paraIso(e.dia, e.horaFim);
    if (!fim || new Date(fim) <= new Date(inicio)) return { ok: false, erro: "O horário de término precisa ser depois do início." };
  }
  const linkBruto = String(e.link ?? "").trim();
  const link = linkBruto ? urlSegura(linkBruto) : "";
  if (linkBruto && !link) return { ok: false, erro: "Confira o link (ex.: https://meet.google.com/…)." };
  const id = e.id && /^[0-9a-f-]{36}$/i.test(e.id) ? e.id : undefined;

  try {
    const eventoId = await gravarEvento({ id, titulo, descricao: String(e.descricao ?? "").trim().slice(0, 1500), inicio, fim, link: link || null, linkTexto: String(e.linkTexto ?? "").trim().slice(0, 30) || null, autor: email });
    await cancelarLembretes(eventoId); // se mudou o horário, os lembretes antigos não valem mais
    let aviso = "";
    const minutos = limparLembretes(e.lembretes);
    if (minutos.length) {
      let feitos = 0;
      for (const m of minutos) if (await criarLembrete(eventoId, titulo, inicio, m, email)) feitos++;
      aviso = feitos ? ` ${feitos} lembrete(s) agendado(s).` : "";
      if (feitos < minutos.length) aviso += ` (${minutos.length - feitos} já passou do horário e não foi agendado.)`;
    }
    if (e.notificar) {
      await avisarEvento(titulo, inicio, email, `/painel/calendario?evento=${eventoId}`);
      aviso = " Comunidade avisada." + aviso;
    }
    limparCalendario();
    return { ok: true, aviso: aviso.trim() };
  } catch (err) {
    const m = (err as { message?: string })?.message ?? "";
    return { ok: false, erro: /does not exist|schema cache|relation/i.test(m) ? "O calendário ainda não existe no Supabase: rode o arquivo supabase/comunidade-etapa10.sql." : "Não foi possível salvar agora. Tente de novo." };
  }
}

export async function excluirEvento(id: string): Promise<Resp> {
  await exigirAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, erro: "Evento não encontrado." };
  try {
    await cancelarLembretes(id);
    const { error } = await supabaseAdmin().from("eventos").delete().eq("id", id);
    if (error) throw new Error(error.message);
    limparCalendario();
    return { ok: true };
  } catch {
    return { ok: false, erro: "Não foi possível excluir agora." };
  }
}

/** Dados do evento ligado a uma postagem (para o formulário de edição da postagem). */
export async function eventoDoPost(postId: string): Promise<{ dia: string; hora: string; horaFim: string; link: string; linkTexto: string } | null> {
  await exigirAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return null;
  try {
    const { data } = await supabaseAdmin().from("eventos").select("*").eq("post_id", postId).maybeSingle();
    const e = data as { inicio: string; fim: string | null; link: string | null; link_texto?: string | null } | null;
    if (!e) return null;
    const tz = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo", ...o });
    return {
      dia: tz(e.inicio, { year: "numeric", month: "2-digit", day: "2-digit" }),
      hora: tz(e.inicio, { hour: "2-digit", minute: "2-digit" }),
      horaFim: e.fim ? tz(e.fim, { hour: "2-digit", minute: "2-digit" }) : "",
      link: e.link ?? "",
      linkTexto: e.link_texto ?? "",
    };
  } catch {
    return null;
  }
}
