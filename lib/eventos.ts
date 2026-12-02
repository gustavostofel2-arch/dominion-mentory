import "server-only";
import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Evento = {
  id: string;
  titulo: string;
  descricao: string;
  inicio: string; // ISO
  fim: string | null;
  link: string | null;
  /** Nome do botão do link (ex.: “Entrar na call”, “Acessar a aula”). */
  linkTexto: string | null;
  postId: string | null;
};

type Linha = { id: string; titulo: string; descricao: string | null; inicio: string; fim: string | null; link: string | null; post_id: string | null; link_texto?: string | null };

/** Eventos de 60 dias atrás até 1 ano à frente (cache curto; salvar um evento limpa na hora). */
export const listarEventos = unstable_cache(
  async (): Promise<Evento[]> => {
    try {
      const de = new Date(Date.now() - 60 * 864e5).toISOString();
      const ate = new Date(Date.now() + 400 * 864e5).toISOString();
      const { data, error } = await supabaseAdmin().from("eventos").select("*").gte("inicio", de).lte("inicio", ate).order("inicio").limit(1000);
      if (error) throw error;
      return ((data ?? []) as Linha[]).map((l) => ({ id: l.id, titulo: l.titulo, descricao: l.descricao ?? "", inicio: l.inicio, fim: l.fim, link: l.link, linkTexto: l.link_texto ?? null, postId: l.post_id }));
    } catch {
      return [];
    }
  },
  ["eventos-v2"],
  { tags: ["eventos"], revalidate: 60 },
);

/** "2026-12-04" + "20:00" (horário de Brasília) → ISO. null se inválido. */
export function paraIso(dia: string, hora: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !/^\d{2}:\d{2}$/.test(hora)) return null;
  const d = new Date(`${dia}T${hora}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
