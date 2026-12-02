-- =====================================================================
-- DOMINION MENTORY | Etapa 12: postagem em mais de uma página + botão com link
-- Rode no SQL Editor do Supabase. Pode rodar de novo sem problema.
-- =====================================================================
alter table public.posts add column if not exists paginas_extra text[] not null default '{}';  -- aparece também nestas páginas
alter table public.posts add column if not exists botao_url   text;                              -- link do botão da postagem
alter table public.posts add column if not exists botao_texto text;                              -- nome do botão

-- Feed em UMA consulta (agora com as páginas extras e o botão) ---------------
drop function if exists public.feed_posts(text, int, boolean, boolean, boolean, text, boolean);

create or replace function public.feed_posts(
  p_email             text,
  p_limite            int     default 30,
  p_so_fixados        boolean default false,
  p_fixados_primeiro  boolean default true,
  p_rascunhos         boolean default false,
  p_pagina            text    default null,
  p_incluir_novidades boolean default false
)
returns table (
  id uuid, titulo text, corpo text, imagem_url text, formato text,
  fixado boolean, publicado boolean, autor_nome text, autor_usuario text,
  criado_em timestamptz, curtidas bigint, comentarios bigint, eu_curti boolean, aviso_tipo text,
  pagina_slug text, paginas_extra text[], botao_url text, botao_texto text
)
language sql
stable
as $$
  select p.id, p.titulo, p.corpo, p.imagem_url, p.formato,
         p.fixado, p.publicado, p.autor_nome, p.autor_usuario, p.criado_em,
         (select count(*) from public.curtidas c where c.post_id = p.id),
         (select count(*) from public.comentarios k where k.post_id = p.id),
         exists (select 1 from public.curtidas c where c.post_id = p.id and c.email = p_email),
         (select a.tipo from public.avisos a where a.post_id = p.id limit 1),
         p.pagina_slug, p.paginas_extra, p.botao_url, p.botao_texto
  from public.posts p
  where (p.publicado or p_rascunhos)
    and (not p_so_fixados or p.fixado)
    and (p_pagina is null
         or p.pagina_slug = p_pagina
         or p_pagina = any (p.paginas_extra)
         or (p_incluir_novidades and p.pagina_slug is null))
  order by (case when p_fixados_primeiro then p.fixado else false end) desc, p.criado_em desc
  limit p_limite
$$;

revoke all on function public.feed_posts(text, int, boolean, boolean, boolean, text, boolean) from public, anon, authenticated;
grant execute on function public.feed_posts(text, int, boolean, boolean, boolean, text, boolean) to service_role;
