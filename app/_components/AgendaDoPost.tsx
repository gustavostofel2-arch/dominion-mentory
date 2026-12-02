import Link from "next/link";
import type { Evento } from "@/lib/eventos";

const TZ = "America/Sao_Paulo";

/** Mini agenda dentro da postagem: quando é, botão para ver no calendário e o botão do link (com o nome que o admin escolheu). */
export default function AgendaDoPost({ evento }: { evento: Evento }) {
  const dia = new Date(evento.inicio).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: TZ });
  const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  return (
    <aside className="post-agenda" aria-label="Agenda">
      <div className="pa-cab"><span>Agenda</span></div>
      <div className="pa-corpo">
        <div className="pa-quando">
          <b>{dia.charAt(0).toUpperCase() + dia.slice(1)}</b>
          <small>
            {hora(evento.inicio)}
            {evento.fim ? ` às ${hora(evento.fim)}` : ""} · horário de Brasília
          </small>
        </div>
        <div className="pa-acoes">
          <Link className="btn mini" href={`/painel/calendario?evento=${evento.id}`}>Ver na agenda</Link>
          {evento.link && (
            <a className="btn primary mini" href={evento.link} target="_blank" rel="noopener noreferrer">
              {evento.linkTexto || "Abrir link"}
            </a>
          )}
        </div>
      </div>
    </aside>
  );
}
