import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { tempoRelativo } from "@/lib/tempo";
import { importarMentorados } from "../actions";
import ConfirmButton from "../ConfirmButton";

export const dynamic = "force-dynamic";

type Evento = { id: string; recebido_em: string; evento: string | null; email: string | null; acao: string | null; detalhe: string | null; payload: unknown };

async function contar(ativo?: boolean): Promise<number> {
  try {
    let q = supabaseAdmin().from("mentorados").select("email", { count: "exact", head: true });
    if (ativo !== undefined) q = q.eq("ativo", ativo);
    const { count } = await q;
    return count ?? 0;
  } catch {
    return 0;
  }
}

async function ultimosEventos(): Promise<{ lista: Evento[]; semTabela: boolean }> {
  try {
    const { data, error } = await supabaseAdmin().from("webhook_eventos").select("*").order("recebido_em", { ascending: false }).limit(40);
    if (error) return { lista: [], semTabela: /does not exist|schema cache|could not find/i.test(error.message) };
    return { lista: (data ?? []) as Evento[], semTabela: false };
  } catch {
    return { lista: [], semTabela: false };
  }
}

const COR: Record<string, string> = { ativou: "st-enviada", desativou: "st-falhou", ignorado: "st-pendente", erro: "st-falhou" };

export default async function AdminAcessos() {
  const [ativos, inativos, { lista, semTabela }, h] = await Promise.all([contar(true), contar(false), ultimosEventos(), headers()]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "seu-site.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const tokenOk = !!process.env.LASTLINK_WEBHOOK_TOKEN;
  const urlBase = `${proto}://${host}/api/webhooks/lastlink`;

  return (
    <>
      <div className="kpis">
        <div className="stat"><b>{ativos}</b><span>mentorados ativos</span></div>
        <div className="stat"><b>{inativos}</b><span>inativos</span></div>
        <div className="stat"><b>{tokenOk ? "Pronto" : "Falta o segredo"}</b><span>webhook da Last Link</span></div>
      </div>

      <div className="panel">
        <h2>1. Webhook da Last Link (entrada automática)</h2>
        <p className="dica">
          Cada compra aprovada ativa o e-mail na hora. Cancelamento, reembolso e chargeback desativam. Admins nunca são desativados.
        </p>
        <div className="fld full" style={{ marginTop: 10 }}>
          <label>URL para colar na Last Link</label>
          <input type="text" readOnly value={`${urlBase}?token=SEU_SEGREDO`} />
          <p className="dica">
            Troque <b>SEU_SEGREDO</b> pelo mesmo texto que você cadastrou na Vercel na variável <code>LASTLINK_WEBHOOK_TOKEN</code> (invente um texto longo, só letras e números).
          </p>
        </div>
        {!tokenOk && (
          <div className="nota" style={{ borderColor: "var(--warn)", background: "var(--warn-soft)", color: "#ffb69b" }}>
            A variável <code>LASTLINK_WEBHOOK_TOKEN</code> ainda não existe na Vercel. Sem ela o endereço recusa tudo (de propósito, para ninguém de fora mexer nos acessos). Cadastre, faça um Redeploy e volte aqui.
          </div>
        )}
      </div>

      <div className="panel" id="importar">
        <h2>2. Importar quem já é aluno (uma vez só)</h2>
        <p className="dica">
          A Last Link só avisa o que acontece <b>daqui para frente</b>. Para quem já está lá: exporte a lista de membros ou vendas ativas (CSV) e cole aqui. O sistema acha os e-mails sozinho, mesmo no meio de outras colunas.
        </p>
        <form action={importarMentorados}>
          <div className="fld full" style={{ marginTop: 10 }}>
            <label>Cole os e-mails (um por linha, ou a planilha inteira)</label>
            <textarea name="lista" rows={8} placeholder={"aluno1@gmail.com\naluno2@hotmail.com\n…"} required />
          </div>
          <label className="chk" style={{ marginTop: 10 }}>
            <input type="checkbox" name="so_estes" />
            <span><b>Só estes ficam ativos:</b> quem está ativo hoje e não aparece na lista é desativado. Admins nunca são desativados. Use só se a lista for COMPLETA.</span>
          </label>
          <div className="acts">
            <ConfirmButton action={importarMentorados} msg="Importar esta lista? Se marcou “só estes ficam ativos”, os que não estão nela perdem o acesso." className="btn primary">Importar lista</ConfirmButton>
          </div>
        </form>
      </div>

      <h3 className="sec-t">Últimos avisos da Last Link</h3>
      {semTabela && (
        <div className="nota" style={{ borderColor: "var(--warn)", background: "var(--warn-soft)", color: "#ffb69b" }}>
          Falta a tabela do registro: rode <code>supabase/comunidade-etapa8.sql</code> no SQL Editor.
        </div>
      )}
      {!semTabela && lista.length === 0 && <p style={{ color: "var(--muted)" }}>Nenhum aviso recebido ainda. Depois de configurar na Last Link, o primeiro aparece aqui.</p>}
      <div className="hist">
        {lista.map((e) => (
          <div className="hist-i" key={e.id} style={{ display: "block" }}>
            <div>
              <b>{e.email ?? "(sem e-mail)"}</b>
              <span>
                <em className={"st " + (COR[e.acao ?? ""] ?? "st-pendente")}>{e.acao ?? "?"}</em> {e.evento ?? "sem nome de evento"} · {e.detalhe}
              </span>
            </div>
            <small>{tempoRelativo(e.recebido_em)}</small>
            <details style={{ marginTop: 6 }}>
              <summary style={{ cursor: "pointer", color: "var(--muted)", fontSize: ".78rem" }}>ver o aviso completo</summary>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: ".72rem", color: "var(--muted)", marginTop: 6 }}>{JSON.stringify(e.payload, null, 2)}</pre>
            </details>
          </div>
        ))}
      </div>
    </>
  );
}
