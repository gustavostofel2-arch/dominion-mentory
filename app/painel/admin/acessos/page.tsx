import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { tempoRelativo } from "@/lib/tempo";
import { adicionarMentorado, importarMentorados } from "../actions";
import ConfirmButton from "../ConfirmButton";
import TabelaAdocao, { type LinhaAdocao } from "./TabelaAdocao";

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

/** Quem são os mentorados ativos e o que cada um já fez: entrar, criar o @, abrir o app instalado, ativar notificações. */
async function adocao(): Promise<{ linhas: LinhaAdocao[]; semColunaApp: boolean }> {
  try {
    const db = supabaseAdmin();
    const [m, p, n] = await Promise.all([
      db.from("mentorados").select("*").eq("ativo", true).limit(5000),
      db.from("perfis").select("email,usuario").limit(10000),
      db.from("push_inscricoes").select("email").limit(20000),
    ]);
    const usuarios = new Map(((p.data ?? []) as { email: string; usuario: string }[]).map((x) => [x.email, x.usuario]));
    const aparelhos = new Map<string, number>();
    for (const x of (n.data ?? []) as { email: string }[]) aparelhos.set(x.email, (aparelhos.get(x.email) ?? 0) + 1);
    const lista = (m.data ?? []) as { email: string; nome: string | null; ultimo_acesso: string | null; app_instalado_em?: string | null }[];
    const semColunaApp = lista.length > 0 && !("app_instalado_em" in lista[0]);
    const linhas = lista
      .map((x) => ({
        email: x.email,
        nome: x.nome,
        usuario: usuarios.get(x.email) && usuarios.get(x.email) !== "-" ? (usuarios.get(x.email) as string) : null,
        entrou: x.ultimo_acesso,
        app: x.app_instalado_em ?? null,
        aparelhos: aparelhos.get(x.email) ?? 0,
      }))
      .sort((a, b) => (a.nome ?? a.email).localeCompare(b.nome ?? b.email, "pt-BR"));
    return { linhas, semColunaApp };
  } catch {
    return { linhas: [], semColunaApp: false };
  }
}

const COR: Record<string, string> = { ativou: "st-enviada", desativou: "st-falhou", ignorado: "st-pendente", erro: "st-falhou" };

export default async function AdminAcessos() {
  const [ativos, inativos, { lista, semTabela }, h, { linhas, semColunaApp }] = await Promise.all([contar(true), contar(false), ultimosEventos(), headers(), adocao()]);
  const total = linhas.length || 1;
  const pct = (n: number) => Math.round((n / total) * 100);
  const nEntrou = linhas.filter((l) => l.entrou).length;
  const nUsuario = linhas.filter((l) => l.usuario).length;
  const nApp = linhas.filter((l) => l.app).length;
  const nPush = linhas.filter((l) => l.aparelhos > 0).length;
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

      <div className="panel" id="manual">
        <h2>Adicionar um e-mail manualmente</h2>
        <p className="dica">Libera o acesso de uma pessoa na hora (ou reativa, se ela já existia).</p>
        <form action={adicionarMentorado}>
          <div className="fgrid">
            <div className="fld">
              <label>E-mail</label>
              <input type="email" name="email" required maxLength={200} placeholder="aluno@gmail.com" />
            </div>
            <div className="fld">
              <label>Nome (opcional)</label>
              <input type="text" name="nome" maxLength={120} placeholder="Nome do aluno" />
            </div>
          </div>
          <div className="acts"><button className="btn primary" type="submit">Adicionar e liberar</button></div>
        </form>
      </div>

      <div className="panel" id="adocao">
        <h2>Adoção da comunidade</h2>
        <p className="dica">O que cada mentorado ativo já fez no sistema. Use os filtros para ver quem falta e copie os e-mails para cobrar no grupo.</p>
        <div className="kpis" style={{ marginTop: 12 }}>
          <div className="stat"><b>{nEntrou}<small className="pct"> {pct(nEntrou)}%</small></b><span>já entraram</span></div>
          <div className="stat"><b>{nUsuario}<small className="pct"> {pct(nUsuario)}%</small></b><span>criaram o @</span></div>
          <div className="stat"><b>{nApp}<small className="pct"> {pct(nApp)}%</small></b><span>abriram o app instalado</span></div>
          <div className="stat"><b>{nPush}<small className="pct"> {pct(nPush)}%</small></b><span>ativaram notificações</span></div>
        </div>
        {semColunaApp && (
          <div className="nota" style={{ borderColor: "var(--warn)", background: "var(--warn-soft)", color: "#ffb69b" }}>
            Para contar quem instalou o app, rode <code>supabase/comunidade-etapa9.sql</code> no SQL Editor. Enquanto isso, essa coluna fica vazia.
          </div>
        )}
        <TabelaAdocao linhas={linhas} />
        <p className="dica" style={{ marginTop: 10 }}>
          “Entrou” é o dia do último login. “App” conta quem abriu o sistema pelo ícone da tela de início (a partir de agora). “Notificações” é quem tem ao menos um aparelho ativo.
        </p>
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
