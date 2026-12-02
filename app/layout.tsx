import type { Metadata, Viewport } from "next";
import "./globals.css";


export const metadata: Metadata = {
  title: "Dominion Mentory",
  description:
    "Dominion Mentory: mentoria para escalar a operação de TikTok Shop com multicontas. Sistema exclusivo para mentorados.",
  icons: {
    icon: [
      { url: "/icons/favicon-v2-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-v2-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-v2-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/icons/favicon-v2-32.png",
    apple: [{ url: "/icons/apple-touch-v2.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;700;900&family=DM+Sans:wght@400;500;700&family=IBM+Plex+Mono:wght@400;500&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
