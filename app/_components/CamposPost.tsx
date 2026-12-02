"use client";

import { useEffect, useState } from "react";
import { eventoDoPost } from "../painel/calendario/actions";
import SeletorLembretes from "./SeletorLembretes";
import EditorTexto from "./EditorTexto";
import UploadImagem from "./UploadImagem";
import CampoEmoji from "./CampoEmoji";

export type PostEditavel = {
  id: string;
  titulo: string;
  corpo: string;
  imagemUrl: string | null;
  formato: string | null;
  fixado: boolean;
  publicado: boolean;
  avisoTipo: "info" | "importante" | "urgente" | null;
  /** Página onde está publicada (slug). Vazio = Novidades. */
  paginaSlug?: string | null;
  /** Se a publicação está agendada: data no formato do campo (horário de Brasília). */
  agendadoPara?: string | null;
};

/** Campos da postagem, iguais ao criar (Admin) e ao editar (menu ⋯ no feed). */
export type OpcaoDestino = { slug: string; rotulo: string };

/**
 * `destino`: a postagem fica NESSA página (quem abriu o formulário de dentro de uma página). Nada para escolher.
 * `opcoes`: só no Admin → Postagens: lista das páginas que têm um bloco de postagens.
 */
export default function CamposPost({
  post,
  retorno,
  destino,
  opcoes,
}: {
  post?: PostEditavel;
  retorno: string;
  destino?: string;
  opcoes?: OpcaoDestino[];
}) {
  // Marcar no calendário (edição: carrega o evento que já existe para esta postagem)
  const [cal, setCal] = useState({ marcar: false, dia: "", hora: "20:00", horaFim: "", link: "", linkTexto: "", lembretes: [60] as number[] });
  const [calPronto, setCalPronto] = useState(!post);
  useEffect(() => {
    if (!post) return;
    let vivo = true;
    eventoDoPost(post.id)
      .then((e) => {
        if (!vivo) return;
        if (e) setCal({ marcar: true, dia: e.dia, hora: e.hora, horaFim: e.horaFim, link: e.link, linkTexto: e.linkTexto, lembretes: [] });
        setCalPronto(true);
      })
      .catch(() => vivo && setCalPronto(false));
    return () => {
      vivo = false;
    };
  }, [post]);
  const setC = (campo: string, v: string | boolean | number[]) => setCal((c) => ({ ...c, [campo]: v }));

  const fixo = destino ?? (opcoes ? undefined : post?.paginaSlug ?? "novidades");
  const inicial = post?.paginaSlug ?? opcoes?.[0]?.slug ?? "novidades";
  const [virarAviso, setVirarAviso] = useState(!!post?.avisoTipo);
  return (
    <div className="campos-post">
      {post && <input type="hidden" name="id" value={post.id} />}
      <input type="hidden" name="retorno" value={retorno} />

      <CampoEmoji nome="titulo" rotulo="Título" max={160} obrigatorio inicial={post?.titulo} placeholder="Ex.: 🔥 Nova aula: como escalar contas" />

      <div className="fld">
        <label>Texto</label>
        <EditorTexto valor={post?.corpo ?? ""} />
      </div>

      <UploadImagem atual={post?.imagemUrl} formatoAtual={post?.formato} />

      {fixo !== undefined ? (
        <input type="hidden" name="pagina_slug" value={fixo} />
      ) : (
        <div className="fld">
          <label>Em qual página publicar</label>
          <select name="pagina_slug" defaultValue={inicial}>
            {(opcoes ?? []).map((d) => <option key={d.slug} value={d.slug}>{d.rotulo}</option>)}
          </select>
          <p className="dica">Só aparecem as páginas que têm um bloco de Postagens.</p>
        </div>
      )}

      <fieldset className="opcoes">
        <legend>Onde aparece</legend>
        <label className="chk">
          <input type="checkbox" name="publicado" defaultChecked={post ? post.publicado : true} />
          <span><b>Publicada</b> em Novidades <small>(desmarque para guardar como rascunho)</small></span>
        </label>
        <label className="chk">
          <input type="checkbox" name="fixado" defaultChecked={post?.fixado ?? false} />
          <span><b>Destacar</b> <small>(fica sempre no topo da página, com o selo “Destaque”)</small></span>
        </label>
      </fieldset>

      <fieldset className="opcoes aviso-op">
        <legend>Aviso no Início</legend>
        <label className="chk">
          <input type="checkbox" name="virar_aviso" checked={virarAviso} onChange={(e) => setVirarAviso(e.target.checked)} />
          <span>
            <b>Transformar esta postagem em aviso</b>
            <small>Para algo urgente ou importante (ex.: call hoje). Aparece no carrossel do Início e, ao tocar, leva para esta postagem.</small>
          </span>
        </label>
        {virarAviso && (
          <div className="fgrid">
            <div className="fld">
              <label>Destaque do aviso</label>
              <select name="aviso_tipo" defaultValue={post?.avisoTipo ?? "importante"}>
                <option value="info">Aviso (azul)</option>
                <option value="importante">Importante (dourado)</option>
                <option value="urgente">Urgente (vermelho pulsando)</option>
              </select>
            </div>
            <div className="fld">
              <label>Fica no ar por</label>
              <select name="aviso_dias" defaultValue={post?.avisoTipo ? "manter" : "1"}>
                {post?.avisoTipo && <option value="manter">Manter como está</option>}
                <option value="1">24 horas</option>
                <option value="3">3 dias</option>
                <option value="7">7 dias</option>
                <option value="0">Sem prazo (até eu tirar)</option>
              </select>
            </div>
            <p className="dica full">A imagem da postagem vai junto no aviso: <b>Banner 16:9</b> aparece larga em cima do aviso; <b>quadrada</b> ou <b>retrato</b> aparece como miniatura ao lado do texto.</p>
          </div>
        )}
      </fieldset>

      <fieldset className="opcoes">
        <legend>Marcar no calendário</legend>
        {calPronto && <input type="hidden" name="cal_visto" value="1" />}
        <label className="chk">
          <input type="checkbox" name="cal_marcar" checked={cal.marcar} disabled={!calPronto} onChange={(e) => setC("marcar", e.target.checked)} />
          <span>
            <b>Marcar esta postagem no calendário</b>
            <small>Ex.: “quinta tem call de tutoria”. Aparece na aba Calendário e cada aluno pode adicionar à própria agenda.</small>
          </span>
        </label>
        {cal.marcar && (
          <div className="fgrid">
            <div className="fld">
              <label>Dia</label>
              <input type="date" name="cal_dia" required value={cal.dia} onChange={(e) => setC("dia", e.target.value)} />
            </div>
            <div className="fld">
              <label>Início (Brasília)</label>
              <input type="time" name="cal_hora" required value={cal.hora} onChange={(e) => setC("hora", e.target.value)} />
            </div>
            <div className="fld">
              <label>Término (opcional)</label>
              <input type="time" name="cal_hora_fim" value={cal.horaFim} onChange={(e) => setC("horaFim", e.target.value)} />
            </div>
            <div className="fld">
              <label>Link da call (opcional)</label>
              <input type="text" name="cal_link" inputMode="url" value={cal.link} placeholder="Link do Meet, Zoom…" onChange={(e) => setC("link", e.target.value)} />
            </div>
            <div className="fld">
              <label>Nome do botão do link (opcional)</label>
              <input type="text" name="cal_link_texto" maxLength={30} value={cal.linkTexto} placeholder="Ex.: Entrar na call, Acessar a aula" onChange={(e) => setC("linkTexto", e.target.value)} />
            </div>
            <div className="fld full">
              <label>Lembretes antes do evento</label>
              <SeletorLembretes nome="cal_lembrete" valor={cal.lembretes} aoMudar={(v) => setC("lembretes", v)} />
            </div>
            <p className="dica full">Para avisar todo mundo agora, marque também “Notificar toda a comunidade” abaixo.</p>
          </div>
        )}
      </fieldset>

      <fieldset className="opcoes">
        <legend>Agendar publicação</legend>
        <div className="fld">
          <label>Publicar em (opcional, horário de Brasília)</label>
          <input type="datetime-local" name="agendar_em" defaultValue={post?.agendadoPara ?? ""} />
          <p className="dica">
            Deixe vazio para publicar agora (ou guardar como rascunho). Com data e hora, a postagem fica guardada e é publicada sozinha no horário,
            já com o aviso e a notificação que você marcou aqui. Acompanhe em <b>Admin → Agenda</b>.
          </p>
        </div>
      </fieldset>

      <label className="chk notificar">
        <input type="checkbox" name="notificar" />
        <span><b>Notificar toda a comunidade</b> (sino + push no celular e computador)</span>
      </label>
    </div>
  );
}
