"use client";

import { useMemo, useState } from "react";

export type LinhaAdocao = {
  email: string;
  nome: string | null;
  usuario: string | null;
  entrou: string | null; // último acesso (ISO)
  app: string | null; // quando abriu o app instalado (ISO)
  aparelhos: number; // aparelhos com notificação ativa
};

const FILTROS = [
  { id: "todos", rotulo: "Todos" },
  { id: "sem-entrar", rotulo: "Nunca entraram" },
  { id: "sem-usuario", rotulo: "Sem @ criado" },
  { id: "sem-app", rotulo: "Sem app instalado" },
  { id: "sem-push", rotulo: "Sem notificações" },
  { id: "completos", rotulo: "Tudo certo" },
] as const;
type Filtro = (typeof FILTROS)[number]["id"];

const passa = (l: LinhaAdocao, f: Filtro) =>
  f === "todos" ||
  (f === "sem-entrar" && !l.entrou) ||
  (f === "sem-usuario" && !l.usuario) ||
  (f === "sem-app" && !l.app) ||
  (f === "sem-push" && l.aparelhos === 0) ||
  (f === "completos" && !!l.entrou && !!l.usuario && !!l.app && l.aparelhos > 0);

const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }) : "—");
const Sim = ({ ok, texto }: { ok: boolean; texto?: string }) => <span className={ok ? "adc-sim" : "adc-nao"}>{ok ? `✓${texto ? " " + texto : ""}` : "—"}</span>;

/** Quem já entrou, criou o @, abriu o app instalado e ativou as notificações, com filtros e busca. */
export default function TabelaAdocao({ linhas }: { linhas: LinhaAdocao[] }) {
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [copiado, setCopiado] = useState(false);

  const contagem = useMemo(() => Object.fromEntries(FILTROS.map((f) => [f.id, linhas.filter((l) => passa(l, f.id)).length])) as Record<Filtro, number>, [linhas]);
  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return linhas.filter((l) => passa(l, filtro) && (!q || l.email.includes(q) || (l.nome ?? "").toLowerCase().includes(q) || (l.usuario ?? "").includes(q)));
  }, [linhas, filtro, busca]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(visiveis.map((l) => l.email).join("\n"));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // sem permissão para copiar: o admin pode selecionar a tabela
    }
  }

  return (
    <>
      <div className="adc-filtros">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" className={filtro === f.id ? "on" : undefined} onClick={() => setFiltro(f.id)}>
            {f.rotulo} <b>{contagem[f.id]}</b>
          </button>
        ))}
      </div>
      <div className="adc-barra">
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail ou @…" aria-label="Buscar" />
        <button type="button" className="btn mini" onClick={copiar} disabled={!visiveis.length}>{copiado ? "Copiado ✓" : `Copiar ${visiveis.length} e-mails`}</button>
      </div>
      <div className="adc-rolagem">
        <table className="adc-tabela">
          <thead>
            <tr><th>Aluno</th><th>@</th><th>Entrou</th><th>App</th><th>Notificações</th></tr>
          </thead>
          <tbody>
            {visiveis.map((l) => (
              <tr key={l.email}>
                <td><b>{l.nome || "—"}</b><small>{l.email}</small></td>
                <td>{l.usuario ? <span className="adc-sim">@{l.usuario}</span> : <span className="adc-nao">—</span>}</td>
                <td><Sim ok={!!l.entrou} texto={dia(l.entrou)} /></td>
                <td><Sim ok={!!l.app} texto={dia(l.app)} /></td>
                <td><Sim ok={l.aparelhos > 0} texto={l.aparelhos > 1 ? `${l.aparelhos} aparelhos` : undefined} /></td>
              </tr>
            ))}
            {!visiveis.length && <tr><td colSpan={5} style={{ color: "var(--muted)", padding: 18 }}>Ninguém neste filtro.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
