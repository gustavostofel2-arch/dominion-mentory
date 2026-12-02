"use client";

import { useEffect } from "react";
import { registrarAppInstalado } from "../painel/notificacoes/actions";

const CHAVE = "dm_app_registrado";

/** Avisa o servidor (uma vez por aparelho) quando a pessoa abre o app instalado na tela de início. */
export default function RegistrarApp() {
  useEffect(() => {
    // a página abriu bem: libera de novo o recarregamento automático (usado quando o site é atualizado com a página aberta)
    const t = setTimeout(() => {
      try {
        sessionStorage.removeItem("dm_recarregou");
      } catch {
        // sem armazenamento
      }
    }, 6000);
    const instalado = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const registrar = async () => {
      try {
        if (localStorage.getItem(CHAVE) === "1") return;
      } catch {
        // sem armazenamento: registra de novo (o servidor só grava a primeira vez)
      }
      const r = await registrarAppInstalado().catch(() => ({ ok: false }));
      if (r.ok) {
        try {
          localStorage.setItem(CHAVE, "1");
        } catch {
          // tudo bem
        }
      }
    };
    if (instalado()) void registrar();
    window.addEventListener("appinstalled", registrar);
    return () => {
      clearTimeout(t);
      window.removeEventListener("appinstalled", registrar);
    };
  }, []);
  return null;
}
