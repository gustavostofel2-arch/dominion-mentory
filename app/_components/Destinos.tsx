"use client";

import { createContext, useContext } from "react";

export type Destino = { slug: string; rotulo: string };

const Ctx = createContext<Destino[]>([]);

/** Páginas que têm um bloco de Postagens (onde uma postagem pode aparecer). Vem do menu do painel. */
export function DestinosProvider({ destinos, children }: { destinos: Destino[]; children: React.ReactNode }) {
  return <Ctx.Provider value={destinos}>{children}</Ctx.Provider>;
}

export const useDestinos = () => useContext(Ctx);
