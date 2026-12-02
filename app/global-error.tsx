"use client";

import { useEffect } from "react";
import { ehErroDeVersaoAntiga, recarregarUmaVez } from "@/lib/erro-velho";

/** Rede de segurança de todo o site: em vez da tela preta com "Application error", mostra uma saída. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    if (ehErroDeVersaoAntiga(error)) recarregarUmaVez();
  }, [error]);

  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, background: "#0a0a0b", color: "#f4f2ec", fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", padding: 24, textAlign: "center" }}>
        <div style={{ maxWidth: 440 }}>
          <h1 style={{ fontSize: "1.4rem", margin: "0 0 10px" }}>Algo travou por aqui</h1>
          <p style={{ color: "#a9a79f", lineHeight: 1.5 }}>
            Provavelmente o site foi atualizado enquanto esta página estava aberta. Recarregar resolve na maioria das vezes.
          </p>
          <button
            type="button"
            onClick={() => window.location.assign("/painel")}
            style={{ marginTop: 14, background: "linear-gradient(180deg,#ffb12a,#ff7a1a)", color: "#1a1000", border: 0, borderRadius: 12, padding: "12px 20px", font: "700 1rem system-ui", cursor: "pointer" }}
          >
            Recarregar o painel
          </button>
          <p style={{ color: "#6f6d66", fontSize: ".75rem", marginTop: 18, overflowWrap: "anywhere" }}>
            Detalhe técnico: {String(error?.message ?? "").slice(0, 160)} {error?.digest ? `(${error.digest})` : ""}
          </p>
        </div>
      </body>
    </html>
  );
}
