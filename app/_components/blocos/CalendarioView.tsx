"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { excluirEvento, salvarEvento } from "../../painel/calendario/actions";
import { mostrarToast } from "@/lib/toast";
import SeletorLembretes from "../SeletorLembretes";

export type EventoCli = { id: string; titulo: string; descricao: string; inicio: string; fim: string | null; link: string | null; linkTexto?: string | null; postId: string | null };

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

type Form = { id?: string; titulo: string; descricao: string; dia: string; hora: string; horaFim: string; link: string; linkTexto: string; lembretes: number[]; notificar: boolean };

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
              <label>Nome do botão do link (opcional)</label>
              <input type="text" value={f.linkTexto} maxLength={30} placeholder="Ex.: Entrar na call, Acessar a aula, Ver o material" onChange={(e) => set("linkTexto", e.target.value)} />
              <p className="dica">É o texto do botão que o aluno vê. Se deixar vazio, aparece “Abrir link”. Só aparece se você colocou o link acima.</p>
            </div>
            <div className="fld">
              <label>Descrição (opcional)</label>
              <textarea className="area-grande" value={f.descricao} maxLength={1500} placeholder="Sobre o que vai ser, o que levar, quem participa…" onChange={(e) => set("descricao", e.target.value)} />
            </div>
            <div className="fld">
              <label>Lembretes antes do evento</label>
              <SeletorLembretes valor={f.lembretes} aoMudar={(v) => set("lembretes", v)} />
              <p className="dica">Marque quantos quiser (até 4). Cada um sai sozinho para toda a comunidade (sino e push) no horário certo. Ao editar um evento, escolha os lembretes de novo.</p>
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
          {e.link && <a className="btn primary mini" href={e.link} target="_blank" rel="noopener noreferrer">{e.linkTexto || "Abrir link"}</a>}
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

type Vista = "mes" | "semana" | "lista";
const HORA_PX = 52;
const H_INI = 6; // a grade da semana começa às 6h
const H_FIM = 24;

const somaDias = (dia: string, n: number) => {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
};
const diaSemana = (dia: string) => new Date(`${dia}T12:00:00Z`).getUTCDay();
const minutosDoDia = (iso: string) => {
  const [h, m] = horaDe(iso).split(":").map(Number);
  return h * 60 + m;
};

/** Distribui eventos que se sobrepõem lado a lado (como no Google Agenda). */
function colunas(evs: EventoCli[]): { e: EventoCli; col: number; total: number }[] {
  const itens = evs
    .map((e) => {
      const ini = minutosDoDia(e.inicio);
      const fim = e.fim && diaDe(e.fim) === diaDe(e.inicio) ? minutosDoDia(e.fim) : ini + 60;
      return { e, ini, fim: Math.max(fim, ini + 30) };
    })
    .sort((a, b) => a.ini - b.ini);
  const saida: { e: EventoCli; col: number; total: number }[] = [];
  let grupo: typeof itens = [];
  let fimGrupo = -1;
  const fechar = () => {
    const fimCol: number[] = [];
    const pos = grupo.map((x) => {
      let c = fimCol.findIndex((f) => f <= x.ini);
      if (c < 0) c = fimCol.length;
      fimCol[c] = x.fim;
      return { x, c };
    });
    for (const { x, c } of pos) saida.push({ e: x.e, col: c, total: fimCol.length });
    grupo = [];
  };
  for (const x of itens) {
    if (grupo.length && x.ini >= fimGrupo) {
      fechar();
      fimGrupo = -1;
    }
    grupo.push(x);
    fimGrupo = Math.max(fimGrupo, x.fim);
  }
  if (grupo.length) fechar();
  return saida;
}

/** Calendário no estilo Google Agenda: mês, semana e lista. Admin cria, edita e exclui. */
export default function CalendarioView({ eventos, admin, titulo }: { eventos: EventoCli[]; admin: boolean; titulo?: string }) {
  const hojeStr = useMemo(() => new Date().toLocaleDateString("sv-SE", { timeZone: TZ }), []);
  const [vista, setVista] = useState<Vista>("mes");
  const [ref, setRef] = useState(hojeStr); // dia de referência (define o mês e a semana mostrados)
  const [dia, setDia] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [aberto, setAberto] = useState<EventoCli | null>(null);
  const [agora, setAgora] = useState<number | null>(null);
  useEffect(() => {
    setAgora(Date.now());
    // no celular a lista é a vista mais confortável
    if (window.matchMedia("(max-width: 640px)").matches) setVista("lista");
    // vindo de uma postagem ou notificação (?evento=ID): vai para o mês do evento e abre os detalhes
    try {
      const alvo = new URLSearchParams(window.location.search).get("evento");
      const e = alvo ? eventos.find((x) => x.id === alvo) : undefined;
      if (e) {
        setVista("mes");
        setRef(diaDe(e.inicio));
        setDia(diaDe(e.inicio));
        setAberto(e);
      }
    } catch {
      // sem o parâmetro: mostra o calendário normal
    }
    const t = setInterval(() => setAgora(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const ano = Number(ref.slice(0, 4));
  const mes = Number(ref.slice(5, 7)) - 1;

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

  const inicioSemana = somaDias(ref, -diaSemana(ref));
  const diasSemana = Array.from({ length: 7 }, (_, i) => somaDias(inicioSemana, i));

  const proximos = useMemo(() => eventos.filter((e) => agora === null || new Date(e.fim ?? e.inicio).getTime() >= agora), [eventos, agora]);
  const listaDia = dia ? porDia.get(dia) ?? [] : [];

  function mover(d: number) {
    if (vista === "semana") setRef(somaDias(ref, 7 * d));
    else if (vista === "mes") {
      const n = new Date(Date.UTC(ano, mes + d, 1));
      setRef(`${n.getUTCFullYear()}-${pad(n.getUTCMonth() + 1)}-01`);
      setDia(null);
    }
  }

  const novo = (dataInicial?: string): Form => ({ titulo: "", descricao: "", dia: dataInicial ?? hojeStr, hora: "20:00", horaFim: "", link: "", linkTexto: "", lembretes: [60], notificar: true });
  const editar = (e: EventoCli): Form => ({ id: e.id, titulo: e.titulo, descricao: e.descricao, dia: diaDe(e.inicio), hora: horaDe(e.inicio), horaFim: e.fim ? horaDe(e.fim) : "", link: e.link ?? "", linkTexto: e.linkTexto ?? "", lembretes: [], notificar: false });
  const abrirEditar = (e: EventoCli) => {
    setAberto(null);
    setForm(editar(e));
  };

  const tituloPeriodo =
    vista === "semana"
      ? `${Number(diasSemana[0].slice(8))} ${MESES[Number(diasSemana[0].slice(5, 7)) - 1].slice(0, 3)} – ${Number(diasSemana[6].slice(8))} ${MESES[Number(diasSemana[6].slice(5, 7)) - 1].slice(0, 3)} ${diasSemana[6].slice(0, 4)}`
      : `${MESES[mes].charAt(0).toUpperCase() + MESES[mes].slice(1)} de ${ano}`;

  // agenda em lista, agrupada por dia
  const grupos = useMemo(() => {
    const m = new Map<string, EventoCli[]>();
    for (const e of proximos) m.set(diaDe(e.inicio), [...(m.get(diaDe(e.inicio)) ?? []), e]);
    return [...m.entries()];
  }, [proximos]);

  const minutosAgora = agora ? minutosDoDia(new Date(agora).toISOString()) : 0;

  return (
    <section className="bloco">
      <div className="wrap">
        {titulo ? <div className="sec-titulo"><h2>{titulo}</h2></div> : null}
        <div className="cal">
          <div className="cal-topo">
            <div className="cal-nav">
              {vista !== "lista" && <button type="button" className="btn mini" onClick={() => mover(-1)} aria-label="Anterior">‹</button>}
              {vista !== "lista" && <h3>{tituloPeriodo}</h3>}
              {vista !== "lista" && <button type="button" className="btn mini" onClick={() => mover(1)} aria-label="Próximo">›</button>}
              {vista === "lista" && <h3>Próximos eventos</h3>}
              <button type="button" className="btn mini" onClick={() => { setRef(hojeStr); setDia(vista === "mes" ? hojeStr : null); }}>Hoje</button>
            </div>
            <div className="cal-acoes-topo">
              <div className="cal-vistas" role="tablist" aria-label="Modo de visualização">
                {([["mes", "Mês"], ["semana", "Semana"], ["lista", "Lista"]] as const).map(([v, r]) => (
                  <button key={v} type="button" role="tab" aria-selected={vista === v} className={vista === v ? "on" : undefined} onClick={() => setVista(v)}>{r}</button>
                ))}
              </div>
              {admin && <button type="button" className="btn primary sm" onClick={() => setForm(novo(vista === "mes" ? dia ?? undefined : undefined))}>＋ Novo evento</button>}
            </div>
          </div>

          {vista === "mes" && (
            <>
              <div className="cal-grade" role="grid" aria-label={`Calendário de ${MESES[mes]} de ${ano}`}>
                {SEMANA.map((s) => <div className="cal-sem" key={s}>{s}</div>)}
                {celulas.map((d, i) => {
                  if (d === null) return <div className="cal-vazio" key={i} />;
                  const k = chaveDia(ano, mes, d);
                  const evs = porDia.get(k) ?? [];
                  return (
                    <div key={i} className={`cal-dia${k === hojeStr ? " hoje" : ""}${k === dia ? " sel" : ""}${evs.length ? " tem" : ""}`}>
                      <button type="button" className="cal-n" onClick={() => setDia(k === dia ? null : k)} aria-label={`${d} de ${MESES[mes]}${evs.length ? `, ${evs.length} evento(s)` : ""}`}>{d}</button>
                      {evs.slice(0, 3).map((e) => <button type="button" className="cal-ev" key={e.id} onClick={() => setAberto(e)}>{horaDe(e.inicio)} {e.titulo}</button>)}
                      {evs.length > 3 && <button type="button" className="cal-mais" onClick={() => setDia(k)}>+{evs.length - 3} mais</button>}
                      {evs.length > 0 && <span className="cal-ponto" aria-hidden />}
                    </div>
                  );
                })}
              </div>
              {dia && (
                <>
                  <h3 className="cal-lista-t">{rotuloDia(dia)}</h3>
                  {listaDia.length === 0 ? (
                    <div className="vazio-card">
                      <b>Nenhum evento neste dia.</b>
                      {admin && <button type="button" className="btn primary sm" onClick={() => setForm(novo(dia))}>＋ Marcar um evento</button>}
                    </div>
                  ) : (
                    <div className="cal-lista">{listaDia.map((e) => <CartaoEvento key={e.id} e={e} admin={admin} aoEditar={abrirEditar} />)}</div>
                  )}
                </>
              )}
            </>
          )}

          {vista === "semana" && (
            <div className="cal-semana" role="grid" aria-label="Calendário da semana">
              <div className="cs-cab">
                <div className="cs-canto" />
                {diasSemana.map((d, i) => (
                  <div key={d} className={`cs-cab-dia${d === hojeStr ? " hoje" : ""}`}>
                    <small>{SEMANA[i]}</small>
                    <b>{Number(d.slice(8))}</b>
                  </div>
                ))}
              </div>
              <div className="cs-corpo" style={{ height: (H_FIM - H_INI) * HORA_PX }}>
                <div className="cs-horas">
                  {Array.from({ length: H_FIM - H_INI }, (_, i) => <span key={i} style={{ top: i * HORA_PX }}>{pad(H_INI + i)}:00</span>)}
                </div>
                {diasSemana.map((d) => (
                  <div key={d} className={`cs-col${d === hojeStr ? " hoje" : ""}`}>
                    {Array.from({ length: H_FIM - H_INI }, (_, i) => <i key={i} className="cs-linha" style={{ top: i * HORA_PX }} />)}
                    {d === hojeStr && minutosAgora >= H_INI * 60 && <i className="cs-agora" style={{ top: ((minutosAgora - H_INI * 60) / 60) * HORA_PX }} />}
                    {colunas(porDia.get(d) ?? []).map(({ e, col, total }) => {
                      const ini = Math.max(minutosDoDia(e.inicio), H_INI * 60);
                      const fimMin = e.fim && diaDe(e.fim) === d ? minutosDoDia(e.fim) : minutosDoDia(e.inicio) + 60;
                      const alt = Math.max(fimMin - ini, 30);
                      return (
                        <button
                          type="button"
                          key={e.id}
                          className="cs-ev"
                          style={{ top: ((ini - H_INI * 60) / 60) * HORA_PX, height: (alt / 60) * HORA_PX - 2, left: `${(col / total) * 100}%`, width: `calc(${100 / total}% - 2px)` }}
                          onClick={() => setAberto(e)}
                        >
                          <b>{horaDe(e.inicio)}</b> {e.titulo}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {vista === "lista" && (
            grupos.length === 0 ? (
              <div className="vazio-card">
                <b>Nenhum evento marcado por enquanto.</b>
                {admin && <button type="button" className="btn primary sm" onClick={() => setForm(novo())}>＋ Marcar um evento</button>}
              </div>
            ) : (
              <div className="cal-agenda">
                {grupos.map(([d, evs]) => (
                  <div key={d} className="cal-grupo">
                    <h3 className="cal-lista-t">{d === hojeStr ? "Hoje · " : ""}{rotuloDia(d)}</h3>
                    <div className="cal-lista">{evs.map((e) => <CartaoEvento key={e.id} e={e} admin={admin} aoEditar={abrirEditar} />)}</div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </div>
      {aberto && createPortal(
        <div className="modal-fundo" role="presentation" onMouseDown={(ev) => ev.target === ev.currentTarget && setAberto(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={aberto.titulo}>
            <header className="modal-topo">
              <b>Evento</b>
              <button type="button" className="x" aria-label="Fechar" onClick={() => setAberto(null)}>×</button>
            </header>
            <div className="modal-corpo" style={{ paddingBottom: 18 }}>
              <CartaoEvento e={aberto} admin={admin} aoEditar={abrirEditar} />
            </div>
          </div>
        </div>,
        document.body,
      )}
      {form && <FormEvento inicial={form} aoFechar={() => setForm(null)} />}
    </section>
  );
}
