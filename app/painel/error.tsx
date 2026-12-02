"use client";

import { useEffect } from "react";
import { ehErroDeVersaoAntiga, recarregarUmaVez } from "@/lib/erro-velho";

/** Erro dentro do painel: o menu continua aí e a pessoa tem uma saída, sem tela preta. */
export default function ErroPainel({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (ehErroDeVersaoAntiga(error)) recarregarUmaVez();
  }, [error]);

  return (
    <main>
      <div className="wrap pg-head">
        <span className="eyebrow">Ops</span>
        <h1>Esta tela travou</h1>
        <p>
          Isso costuma acontecer quando o site é atualizado com a página aberta. Tente de novo; se continuar, recarregue o painel.
        </p>
        <div className="acts" style={{ marginTop: 18 }}>
          <button type="button" className="btn primary" onClick={() => reset()}>Tentar de novo</button>
          <button type="button" className="btn" onClick={() => window.location.assign("/painel")}>Recarregar o painel</button>
        </div>
        <p className="dica" style={{ marginTop: 14, overflowWrap: "anywhere" }}>
          Detalhe técnico: {String(error?.message ?? "").slice(0, 160)} {error?.digest ? `(${error.digest})` : ""}
        </p>
      </div>
    </main>
  );
}
