import { ImageResponse } from "next/og";

// Gera só o ícone pequeno da barra de notificações: /icons/badge-96.png
export async function GET(_req: Request, { params }: { params: Promise<{ nome: string }> }) {
  const { nome } = await params;

  if (nome === "badge-96.png") {
    // Ícone pequeno da barra de notificações do Android: só a silhueta, em branco.
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="80" height="80" viewBox="0 0 64 64">
            <path d="M6 46 3 18l14 12 15-20 15 20 14-12-3 28z" fill="white" />
            <rect x="8" y="49" width="48" height="7" rx="2" fill="white" />
          </svg>
        </div>
      ),
      { width: 96, height: 96 },
    );
  }

  // endereços antigos (apps instalados e notificações antigas): levam para o ícone novo
  const novo: Record<string, string> = { "icon-192.png": "/icons/icon-v2-192.png", "icon-512.png": "/icons/icon-v2-512.png" };
  if (novo[nome]) return Response.redirect(new URL(novo[nome], _req.url), 308);
  return new Response("Não encontrado", { status: 404 });
}
