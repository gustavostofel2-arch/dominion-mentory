"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { excluirEvento, salvarEvento } from "../../painel/calendario/actions";
import { mostrarToast } from "@/lib/toast";

export type EventoCli = { id: string; titulo: string; descricao: string; inicio: string; fim: string | null; link: string | null; postId: string | null };

const TZ = "America/Sao_Paulo";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const diaDe = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ }); // 2026-12-04
const horaDe = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const pad = (n: number) => String(n).padStart(2, "0");
const chaveDia = (a: number, m: number, d: number) => `${a}-${pad(m + 1)}-${pad(d)}`;

function rotuloDia(dia: string) {
  const [a, m, d] = dia.split("-").map(Number);
  const s = new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function linkGoogle(e: EventoCli) {
  const fim = e.fim ?? new Date(new Date(e.inicio).getTime() + 3600_000).toISOString();
  const p = new URLSearchParams({ action: "TEMPLATE", text: e.titulo, dates: `${utc(e.inicio)}/${utc(fim)}`, details: [e.descricao, e.link].filter(Boolean).join("\n\n"), location: e.link ?? "" });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

function baixarIcs(e: EventoCli) {
  const fim = e.fim ?? new Date(new Date(e.inicio).getTime() + 3600_000).toISOString();
  const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dominion Mentory//Calendario//PT", "BEGIN:VEVENT", `UID:${e.id}@dominion-mentory`, `DTSTAMP:${utc(new Date().toISOString())}`, `DTSTART:${utc(e.inicio)}`, `DTEND:${utc(fim)}`, `SUMMARY:${esc(e.titulo)}`, `DESCRIPTION:${esc([e.descricao, e.link].filter(Boolean).join("\n\n"))}`, e.link ? `URL:${e.link}` : "", "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${e.titulo.replace(/[^\w\-]+/g, "-").slice(0, 40) || "evento"}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

type Form = { id?: string; titulo: string; descricao: string; dia: string; hora: string; horaFim: string; link: string; lembrete: string; notificar: boolean };

function FormEvento({ inicial, aoFechar }: { inicial: Form; aoFechar: () => void }) {
  const router = useRouter();
  const [f, setF] = useState<Form>(inicial);
  const [erro, setErro] = useState("");
  const [salvando, salvar] = useTransition();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !salvando && aoFechar();
    document.addEventListener("keydown", esc);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.style.overflow = antes;
    };
  }, [aoFechar, salvando]);

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    salvar(async () => {
      const r = await salvarEvento(f);
      if (!r.ok) return setErro(r.erro);
      mostrarToast({ texto: "Evento salvo." + (r.aviso ? " " + r.aviso : ""), tipo: "ok" });
      router.refresh();
      aoFechar();
    });
  }

  return createPortal(
    <div className="modal-fundo" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && !salvando && aoFechar()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={f.id ? "Editar evento" : "Novo evento"}>
        <header className="modal-topo">
          <b>{f.id ? "Editar evento" : "Novo evento"}</b>
          <button type="button" className="x" aria-label="Fechar" onClick={aoFechar}>×</button>
        </header>
        <form className="modal-corpo" onSubmit={enviar}>
          <div className="campos-post">
            <div className="fld">
              <label>Título</label>
              <input type="text" value={f.titulo} maxLength={140} required placeholder="Ex.: Call de tutoria — Dominion Flow" onChange={(e) => set("titulo", e.target.value)} />
            </div>
            <div className="fgrid">
              <div className="fld">
                <label>Dia</label>
                <input type="date" value={f.dia} required onChange={(e) => set("dia", e.target.value)} />
              </div>
              <div className="fld">
                <label>Início (Brasília)</label>
                <input type="time" value={f.hora} required onChange={(e) => set("hora", e.target.value)} />
              </div>
              <div className="fld">
                <label>Término (opcional)</label>
                <input type="time" value={f.horaFim} onChange={(e) => set("horaFim", e.target.value)} />
              </div>
            </div>
            <div className="fld">
              <label>Link da call (opcional)</label>
              <input type="text" inputMode="url" value={f.link} placeholder="Link do Meet, Zoom…" onChange={(e) => set("link", e.target.value)} />
            </div>
            <div className="fld">
              <label>Descrição (opcional)</label>
              <textarea className="area-grande" value={f.descricao} maxLength={1500} placeholder="Sobre o que vai ser, o que levar, quem participa…" onChange={(e) => set("descricao", e.target.value)} />
            </div>
            <div className="fld">
              <label>Lembrete antes do evento</label>
              <select value={f.lembrete} onChange={(e) => set("lembrete", e.target.value)}>
                <option value="0">Sem lembrete</option>
                <option value="15">15 minutos antes</option>
                <option value="60">1 hora antes</option>
                <option value="180">3 horas antes</option>
                <option value="1440">1 dia antes</option>
              </select>
              <p className="dica">O lembrete sai sozinho para toda a comunidade (sino e push) no horário certo.</p>
            </div>
            <label className="chk notificar">
              <input type="checkbox" checked={f.notificar} onChange={(e) => set("notificar", e.target.checked)} />
              <span><b>Avisar a comunidade agora</b> que este evento foi marcado (sino + push)</span>
            </label>
          </div>
          {erro && <p className="erro-in" role="alert" style={{ marginTop: 12 }}>{erro}</p>}
          <div className="modal-rodape">
            <button type="button" className="btn" onClick={aoFechar} disabled={salvando}>Cancelar</button>
            <button type="submit" className="btn primary" disabled={salvando}>{salvando ? "Salvando…" : "Salvar evento"}</button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

function CartaoEvento({ e, admin, aoEditar }: { e: EventoCli; admin: boolean; aoEditar: (e: EventoCli) => void }) {
  const router = useRouter();
  const [ocupado, apagar] = useTransition();
  return (
    <article className="cal-card">
      <div className="cal-hora">
        <b>{horaDe(e.inicio)}</b>
        {e.fim && <small>até {horaDe(e.fim)}</small>}
      </div>
      <div className="cal-corpo">
        <small className="cal-data">{rotuloDia(diaDe(e.inicio))}</small>
        <h4>{e.titulo}</h4>
        {e.descricao && <p>{e.descricao}</p>}
        <div className="cal-acoes">
          {e.link && <a className="btn primary mini" href={e.link} target="_blank" rel="noopener noreferrer">Entrar na call</a>}
          {e.postId && <a className="btn mini" href={`/painel/novidades/${e.postId}`}>Ver postagem</a>}
          <a className="btn mini" href={linkGoogle(e)} target="_blank" rel="noopener noreferrer">+ Google Agenda</a>
          <button type="button" className="btn mini" onClick={() => baixarIcs(e)}>⬇ Outro calendário (.ics)</button>
          {admin && (
            <>
              <button type="button" className="btn mini" onClick={() => aoEditar(e)}>Editar</button>
              <button
                type="button"
                className="btn danger mini"
                disabled={ocupado}
                onClick={() => {
                  if (!window.confirm(`Excluir o evento “${e.titulo}”?`)) return;
                  apagar(async () => {
                    const r = await excluirEvento(e.id);
                    if (!r.ok) return mostrarToast({ texto: r.erro, tipo: "erro" });
                    mostrarToast({ texto: "Evento excluído.", tipo: "ok" });
                    router.refresh();
                  });
                }}
              >
                Excluir
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

/** Calendário do mês, com a lista do dia escolhido e os próximos eventos. Admin cria, edita e exclui. */
export default function CalendarioView({ eventos, admin, titulo }: { eventos: EventoCli[]; admin: boolean; titulo?: string }) {
  const hojeStr = useMemo(() => new Date().toLocaleDateString("sv-SE", { timeZone: TZ }), []);
  const [ano, setAno] = useState(() => Number(hojeStr.slice(0, 4)));
  const [mes, setMes] = useState(() => Number(hojeStr.slice(5, 7)) - 1);
  const [dia, setDia] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [agora, setAgora] = useState<number | null>(null);
  useEffect(() => setAgora(Date.now()), []);

  const porDia = useMemo(() => {
    const m = new Map<string, EventoCli[]>();
    for (const e of eventos) {
      const k = diaDe(e.inicio);
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return m;
  }, [eventos]);

  const primeiroDiaSemana = new Date(Date.UTC(ano, mes, 1)).getUTCDay();
  const diasNoMes = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const celulas: (number | null)[] = [...Array(primeiroDiaSemana).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => i + 1)];
  while (celulas.length % 7) celulas.push(null);

  const proximos = useMemo(() => eventos.filter((e) => agora === null || new Date(e.fim ?? e.inicio).getTime() >= agora).slice(0, 8), [eventos, agora]);
  const lista = dia ? porDia.get(dia) ?? [] : proximos;

  function mudarMes(d: number) {
    const n = new Date(Date.UTC(ano, mes + d, 1));
    setAno(n.getUTCFullYear());
    setMes(n.getUTCMonth());
    setDia(null);
  }

  const novo = (dataInicial?: string): Form => ({ titulo: "", descricao: "", dia: dataInicial ?? hojeStr, hora: "20:00", horaFim: "", link: "", lembrete: "60", notificar: true });
  const editar = (e: EventoCli): Form => ({ id: e.id, titulo: e.titulo, descricao: e.descricao, dia: diaDe(e.inicio), hora: horaDe(e.inicio), horaFim: e.fim ? horaDe(e.fim) : "", link: e.link ?? "", lembrete: "0", notificar: false });

  return (
    <section className="bloco">
      <div className="wrap">
        {titulo ? <div className="sec-titulo"><h2>{titulo}</h2></div> : null}
        <div className="cal">
          <div className="cal-topo">
            <div className="cal-nav">
              <button type="button" className="btn mini" onClick={() => mudarMes(-1)} aria-label="Mês anterior">‹</button>
              <h3>{MESES[mes].charAt(0).toUpperCase() + MESES[mes].slice(1)} de {ano}</h3>
              <button type="button" className="btn mini" onClick={() => mudarMes(1)} aria-label="Próximo mês">›</button>
              <button type="button" className="btn mini" onClick={() => { setAno(Number(hojeStr.slice(0, 4))); setMes(Number(hojeStr.slice(5, 7)) - 1); setDia(hojeStr); }}>Hoje</button>
            </div>
            {admin && <button type="button" className="btn primary sm" onClick={() => setForm(novo(dia ?? undefined))}>＋ Novo evento</button>}
          </div>

          <div className="cal-grade" role="grid" aria-label={`Calendário de ${MESES[mes]} de ${ano}`}>
            {SEMANA.map((s) => <div className="cal-sem" key={s}>{s}</div>)}
            {celulas.map((d, i) => {
              if (d === null) return <div className="cal-vazio" key={i} />;
              const k = chaveDia(ano, mes, d);
              const evs = porDia.get(k) ?? [];
              return (
                <button type="button" key={i} className={`cal-dia${k === hojeStr ? " hoje" : ""}${k === dia ? " sel" : ""}${evs.length ? " tem" : ""}`} onClick={() => setDia(k === dia ? null : k)} aria-label={`${d} de ${MESES[mes]}${evs.length ? `, ${evs.length} evento(s)` : ""}`}>
                  <span className="cal-n">{d}</span>
                  {evs.slice(0, 2).map((e) => <span className="cal-ev" key={e.id}>{horaDe(e.inicio)} {e.titulo}</span>)}
                  {evs.length > 2 && <span className="cal-mais">+{evs.length - 2}</span>}
                  {evs.length > 0 && <span className="cal-ponto" aria-hidden />}
                </button>
              );
            })}
          </div>

          <h3 className="cal-lista-t">{dia ? rotuloDia(dia) : "Próximos eventos"}</h3>
          {lista.length === 0 ? (
            <div className="vazio-card">
              <b>{dia ? "Nenhum evento neste dia." : "Nenhum evento marcado por enquanto."}</b>
              {admin && <button type="button" className="btn primary sm" onClick={() => setForm(novo(dia ?? undefined))}>＋ Marcar um evento</button>}
            </div>
          ) : (
            <div className="cal-lista">
              {lista.map((e) => <CartaoEvento key={e.id} e={e} admin={admin} aoEditar={(x) => setForm(editar(x))} />)}
            </div>
          )}
        </div>
      </div>
      {form && <FormEvento inicial={form} aoFechar={() => setForm(null)} />}
    </section>
  );
}
