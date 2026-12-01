import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/** Todos os e-mails de um texto (lista, CSV, planilha colada), em minúsculo e sem repetir. */
export function extrairEmails(texto: string): string[] {
  const achados = texto.match(EMAIL) ?? [];
  return [...new Set(achados.map((e) => e.toLowerCase().trim()))];
}

export type Acao = "ativar" | "desativar" | "ignorar";

// eventos que NÃO mudam o acesso (ainda pendentes, só informativos ou ambíguos)
const SINAIS_IGNORAR = ["solicitad", "requested", "pendente", "pending", "periodo_de_reembolso", "refund_period", "liberacao_e_remocao", "fatura", "invoice", "abandon"];
const SINAIS_DESATIVAR = ["cancel", "refund", "reembols", "chargeback", "estorn", "expire", "expir", "ended", "inativ", "overdue", "atras", "inadimpl", "blocked", "bloque", "revoked", "revog", "remov", "remocao", "fim", "end_"];
const SINAIS_ATIVAR = ["confirm", "approved", "aprov", "paid", "pago", "access_started", "acesso_iniciado", "active", "ativ", "renew", "renov", "recurrent_payment", "started", "complet", "inicio", "liberad", "liberacao"];

/** Decide o que fazer a partir do nome do evento. Nomes que não reconhecemos são ignorados (e ficam registrados). */
export function classificarEvento(evento: string): Acao {
  // sem acento, minúsculo, palavras ligadas por "_": "Fim liberação de acesso" vira "fim_liberacao_de_acesso"
  const e = evento.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_");
  if (!e) return "ignorar";
  if (SINAIS_IGNORAR.some((x) => e.includes(x))) return "ignorar";
  // desligar vem primeiro: "fim da liberação" tem a palavra "liberação", mas é o contrário de ativar
  if (SINAIS_DESATIVAR.some((x) => e.includes(x))) return "desativar";
  if (SINAIS_ATIVAR.some((x) => e.includes(x))) return "ativar";
  return "ignorar";
}

type Obj = Record<string, unknown>;
const ehObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/** Procura o nome do evento em campos comuns (Event, event, type, evento...). */
export function acharEvento(p: unknown): string {
  if (!ehObj(p)) return "";
  for (const k of Object.keys(p)) {
    if (/^(event|evento|type|tipo|event_?name|event_?type|notification_?type)$/i.test(k) && typeof p[k] === "string") return p[k] as string;
  }
  for (const v of Object.values(p)) {
    if (ehObj(v)) {
      const r = acharEvento(v);
      if (r) return r;
    }
  }
  return "";
}

/**
 * Procura o e-mail do COMPRADOR no corpo do webhook. Prefere campos dentro de "buyer/customer/member/subscriber/user/cliente/comprador";
 * se não achar, aceita o primeiro e-mail que encontrar (menos o do vendedor/produtor).
 */
export function acharEmail(p: unknown): { email: string; nome: string | null } | null {
  type Achado = { email: string; nome: string | null; caminho: string };
  const lista: Achado[] = [];
  const andar = (v: unknown, caminho: string, pai?: Obj) => {
    if (typeof v === "string") {
      if (/e-?mail/i.test(caminho.split(".").pop() ?? "") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) {
        const nome = pai ? Object.entries(pai).find(([k, x]) => /^(name|nome|full_?name)$/i.test(k) && typeof x === "string")?.[1] : null;
        lista.push({ email: v.trim().toLowerCase(), nome: typeof nome === "string" ? nome.trim().slice(0, 120) : null, caminho: caminho.toLowerCase() });
      }
      return;
    }
    if (Array.isArray(v)) v.slice(0, 20).forEach((x, i) => andar(x, `${caminho}[${i}]`, pai));
    else if (ehObj(v)) for (const [k, x] of Object.entries(v)) andar(x, caminho ? `${caminho}.${k}` : k, v);
  };
  andar(p, "");
  const naoComprador = /seller|vendedor|producer|produtor|owner|affiliate|afiliado|creator|criador|company|empresa/;
  const comprador = lista.find((a) => /buyer|customer|member|subscriber|user|cliente|comprador|aluno|membro|assinante/.test(a.caminho) && !naoComprador.test(a.caminho));
  const qualquer = lista.find((a) => !naoComprador.test(a.caminho));
  const r = comprador ?? qualquer;
  return r ? { email: r.email, nome: r.nome } : null;
}

/** Ativa ou desativa um e-mail. Nunca desativa quem é admin. */
export async function aplicarAcesso(email: string, acao: "ativar" | "desativar", nome: string | null): Promise<{ resultado: string }> {
  const db = supabaseAdmin();
  if (acao === "desativar") {
    const { data: adm } = await db.from("admins").select("email").eq("email", email).maybeSingle();
    if (adm) return { resultado: "É admin: não foi desativado." };
    const { data } = await db.from("mentorados").update({ ativo: false }).eq("email", email).select("email");
    return { resultado: data?.length ? "Acesso desativado." : "E-mail não estava na lista." };
  }
  const { data: atual } = await db.from("mentorados").select("email,ativo,nome").eq("email", email).maybeSingle();
  if (atual) {
    const campos: Record<string, unknown> = { ativo: true };
    if (!(atual as { nome: string | null }).nome && nome) campos.nome = nome;
    const { error } = await db.from("mentorados").update(campos).eq("email", email);
    if (error) throw error;
    return { resultado: (atual as { ativo: boolean }).ativo ? "Já estava ativo." : "Acesso reativado." };
  }
  const { error } = await db.from("mentorados").insert({ email, nome, ativo: true, observacao: "Last Link" });
  if (error) throw error;
  return { resultado: "Novo mentorado ativado." };
}
