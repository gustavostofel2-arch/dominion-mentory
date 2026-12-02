import "server-only";
import * as webpushModulo from "web-push";

// web-push é CommonJS: dependendo de como o servidor o carrega, as funções ficam em "default" ou direto no módulo
type WebPush = typeof import("web-push");
const webpush: WebPush = ((webpushModulo as unknown as { default?: WebPush }).default ?? webpushModulo) as WebPush;
import { revalidateTag, unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type TipoNotif = "post" | "aviso" | "manual";

export type Notif = {
  id: string;
  tipo: TipoNotif;
  titulo: string;
  texto: string;
  link: string | null;
  imagemUrl: string | null;
  criadoEm: string;
  nova?: boolean;
};

export function pushConfigurado(): boolean {
  return !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

type Linha = {
  id: string;
  tipo: TipoNotif;
  titulo: string;
  texto: string;
  link: string | null;
  imagem_url: string | null;
  criado_em: string;
};

function paraNotif(l: Linha): Notif {
  return { id: l.id, tipo: l.tipo, titulo: l.titulo, texto: l.texto, link: l.link, imagemUrl: l.imagem_url, criadoEm: l.criado_em };
}

export async function listarNotificacoes(limite = 30): Promise<Notif[]> {
  try {
    const { data, error } = await supabaseAdmin()
      .from("notificacoes")
      .select("id,tipo,titulo,texto,link,imagem_url,criado_em")
      .order("criado_em", { ascending: false })
      .limit(limite);
    if (error) throw error;
    return ((data ?? []) as Linha[]).map(paraNotif);
  } catch {
    return [];
  }
}

/** Quantas notificações a pessoa ainda não viu (número vermelho do sino). Cache curto: não pesa a cada clique. */
export async function contarNaoLidas(email: string | null): Promise<number> {
  if (!email) return 0;
  return contarEmCache(email);
}

const contarEmCache = unstable_cache(
  async (email: string) => contarNaoLidasAgora(email),
  ["nao-lidas-v1"],
  { tags: ["notificacoes"], revalidate: 20 },
);

async function contarNaoLidasAgora(email: string): Promise<number> {
  try {
    const db = supabaseAdmin();
    const { data } = await db.from("notif_estado").select("lido_ate").eq("email", email).maybeSingle();
    const desde = (data as { lido_ate?: string } | null)?.lido_ate ?? new Date(Date.now() - 3 * 864e5).toISOString();
    const { count } = await db.from("notificacoes").select("id", { count: "exact", head: true }).gt("criado_em", desde);
    return Math.min(count ?? 0, 99);
  } catch {
    return 0;
  }
}

export async function lerLidoAte(email: string): Promise<string> {
  try {
    const { data } = await supabaseAdmin().from("notif_estado").select("lido_ate").eq("email", email).maybeSingle();
    return (data as { lido_ate?: string } | null)?.lido_ate ?? new Date(Date.now() - 3 * 864e5).toISOString();
  } catch {
    return new Date().toISOString();
  }
}

/** revalidar: só pode ser true dentro de uma ação (não durante a renderização da página). */
export async function marcarLidas(email: string, revalidar = false) {
  try {
    await supabaseAdmin().from("notif_estado").upsert({ email, lido_ate: new Date().toISOString() });
    if (revalidar) revalidateTag("notificacoes");
  } catch {
    // não derruba a tela
  }
}

export type Resultado = { ok: boolean; push: number; falhas: number; semPush?: boolean; erro?: string; erroPush?: string; limiteDia?: boolean };

/** Teto de push por dia para o que é AGENDADO (agendamentos e lembretes). O que você envia na hora, clicando, não tem teto. Ajustável com PUSH_LIMITE_AGENDADOS. */
export function limitePushAgendados(): number {
  const n = Number(process.env.PUSH_LIMITE_AGENDADOS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 20;
}

const inicioDiaBR = () => {
  const agoraBR = new Date(Date.now() - 3 * 3600_000);
  return new Date(Date.UTC(agoraBR.getUTCFullYear(), agoraBR.getUTCMonth(), agoraBR.getUTCDate(), 3, 0, 0)).toISOString();
};

/** Quantas notificações já foram enviadas hoje (dia de Brasília), de qualquer tipo. */
export async function enviosHoje(): Promise<number> {
  try {
    const { count } = await supabaseAdmin().from("notificacoes").select("id", { count: "exact", head: true }).gte("criado_em", inicioDiaBR());
    return count ?? 0;
  } catch {
    return 0;
  }
}

/** Quantos envios AGENDADOS já saíram hoje (cada item da Agenda enviado vale 1). */
export async function agendadosHoje(): Promise<number> {
  try {
    const { count } = await supabaseAdmin().from("agenda").select("id", { count: "exact", head: true }).in("status", ["enviada", "enviando"]).gte("concluido_em", inicioDiaBR());
    return count ?? 0;
  } catch {
    return 0;
  }
}

/** Cria a notificação para toda a comunidade (sino) e dispara o push para quem ativou. */
export async function notificarTodos(n: {
  tipo: TipoNotif;
  titulo: string;
  texto: string;
  link?: string | null;
  imagemUrl?: string | null;
  refId?: string | null;
  autorEmail?: string | null;
  /** Só sino, sem push (usado quando o teto diário de envios agendados foi atingido). */
  semPush?: boolean;
}): Promise<Resultado> {
  const db = supabaseAdmin();
  const texto = n.texto.slice(0, 180);
  const { data, error } = await db
    .from("notificacoes")
    .insert({
      tipo: n.tipo,
      titulo: n.titulo.slice(0, 120),
      texto,
      link: n.link ?? null,
      imagem_url: n.imagemUrl ?? null,
      ref_id: n.refId ?? null,
      autor_email: n.autorEmail ?? null,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, push: 0, falhas: 0, erro: error?.message ?? "falha ao criar" };
  const id = (data as { id: string }).id;

  if (!pushConfigurado()) return { ok: true, push: 0, falhas: 0, semPush: true };

  // teto dos envios agendados: a notificação fica só no sino (não gasta envios nem enche o celular dos alunos)
  if (n.semPush) return { ok: true, push: 0, falhas: 0, limiteDia: true };

  // a notificação do sino já foi criada; um problema no push não pode derrubar o envio nem esconder o motivo
  try {
    return await enviarPush(db, id, n, texto);
  } catch (e) {
    const motivo = (e as { message?: string } | null)?.message ?? "erro desconhecido";
    return { ok: true, push: 0, falhas: 0, erroPush: motivo.slice(0, 160) };
  }
}

async function enviarPush(
  db: ReturnType<typeof supabaseAdmin>,
  id: string,
  n: { titulo: string; link?: string | null; imagemUrl?: string | null },
  texto: string,
): Promise<Resultado> {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "https://dominion-mentory-three.vercel.app",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );

  // só quem ainda é mentorado ativo recebe
  const [subs, ativos] = await Promise.all([
    db.from("push_inscricoes").select("endpoint,email,p256dh,auth").limit(5000),
    db.from("mentorados").select("email").eq("ativo", true).limit(20000),
  ]);
  const ativosSet = new Set(((ativos.data ?? []) as { email: string }[]).map((x) => x.email));
  const lista = ((subs.data ?? []) as { endpoint: string; email: string; p256dh: string; auth: string }[]).filter((s) =>
    ativosSet.has(s.email),
  );

  const carga = JSON.stringify({
    titulo: n.titulo.slice(0, 120),
    texto,
    link: n.link ?? "/painel",
    imagem: n.imagemUrl ?? undefined,
    tag: `dominion-${id}`,
  });

  let ok = 0;
  let falhas = 0;
  const mortos: string[] = [];
  for (let i = 0; i < lista.length; i += 25) {
    const lote = lista.slice(i, i + 25);
    const rs = await Promise.allSettled(
      lote.map((s) =>
        webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 86400, urgency: "high" }),
      ),
    );
    rs.forEach((r, k) => {
      if (r.status === "fulfilled") ok++;
      else {
        falhas++;
        const code = (r.reason as { statusCode?: number } | null)?.statusCode;
        if (code === 404 || code === 410) mortos.push(lote[k].endpoint);
      }
    });
  }
  if (mortos.length) await db.from("push_inscricoes").delete().in("endpoint", mortos);
  await db.from("notificacoes").update({ push_ok: ok, push_falha: falhas }).eq("id", id);
  return { ok: true, push: ok, falhas };
}
