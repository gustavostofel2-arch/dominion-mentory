"use client";

import { useState } from "react";
import { MAX_LEMBRETES, MAX_MINUTOS, OPCOES_LEMBRETE, rotuloAntes } from "@/lib/lembretes";

/**
 * Escolha dos lembretes de um evento: vários ao mesmo tempo (15 min, 30 min, 1 h, 3 h, 1 dia) e um tempo personalizado.
 * Com `nome`, cada lembrete vai no formulário como um campo repetido (para os formulários que enviam por <form>).
 */
export default function SeletorLembretes({ valor, aoMudar, nome }: { valor: number[]; aoMudar: (v: number[]) => void; nome?: string }) {
  const [outro, setOutro] = useState("");
  const [erro, setErro] = useState("");
  const lista = [...new Set([...OPCOES_LEMBRETE.map(Number), ...valor])].sort((a, b) => a - b);

  function alternar(min: number) {
    setErro("");
    if (valor.includes(min)) return aoMudar(valor.filter((x) => x !== min));
    if (valor.length >= MAX_LEMBRETES) return setErro(`No máximo ${MAX_LEMBRETES} lembretes por evento.`);
    aoMudar([...valor, min]);
  }

  function adicionarOutro() {
    const n = Math.round(Number(outro));
    if (!Number.isFinite(n) || n < 1 || n > MAX_MINUTOS) return setErro(`Digite de 1 a ${MAX_MINUTOS} minutos (até 7 dias).`);
    setOutro("");
    if (!valor.includes(n)) alternar(n);
  }

  return (
    <div className="lemb">
      <div className="lemb-chips" role="group" aria-label="Lembretes">
        {lista.map((m) => (
          <button type="button" key={m} className={valor.includes(m) ? "on" : undefined} aria-pressed={valor.includes(m)} onClick={() => alternar(m)}>
            {rotuloAntes(m)}
          </button>
        ))}
      </div>
      <div className="lemb-outro">
        <input type="number" min={1} max={MAX_MINUTOS} inputMode="numeric" value={outro} placeholder="Outro: minutos antes" onChange={(e) => setOutro(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); adicionarOutro(); } }} />
        <button type="button" className="btn mini" onClick={adicionarOutro}>Adicionar</button>
      </div>
      {erro && <span className="erro-in">{erro}</span>}
      {nome && valor.map((m) => <input type="hidden" key={m} name={nome} value={m} />)}
    </div>
  );
}
