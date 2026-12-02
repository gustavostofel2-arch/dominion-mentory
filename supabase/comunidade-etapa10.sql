-- =====================================================================
-- DOMINION MENTORY | Etapa 10: Calendário (calls, aulas e datas importantes)
-- Rode no SQL Editor do Supabase. Pode rodar de novo sem problema.
-- =====================================================================
create table if not exists public.eventos (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null,
  descricao   text not null default '',
  inicio      timestamptz not null,
  fim         timestamptz,
  link        text,                                        -- link da call (Meet, Zoom...)
  post_id     uuid references public.posts(id) on delete cascade,  -- evento criado a partir de uma postagem
  autor_email text,
  criado_em   timestamptz not null default now()
);
create index if not exists eventos_inicio_idx on public.eventos (inicio);
create unique index if not exists eventos_post_uniq on public.eventos (post_id) where post_id is not null;

alter table public.eventos enable row level security;
revoke all on public.eventos from anon, authenticated;

-- Cria a aba "Calendário" no menu (se ainda não existir) ------------------------------
insert into public.paginas (slug, titulo, etiqueta, descricao, icone, no_menu, visivel, mostrar_cabecalho, protegida, ordem)
select 'calendario', 'Calendário', 'Comunidade',
       'Calls, aulas e datas importantes. Toque em um evento para ver os detalhes e adicionar à sua agenda.',
       'grid', true, true, true, false, 15
 where not exists (select 1 from public.paginas where slug = 'calendario');

insert into public.blocos (pagina_id, tipo, dados, ordem)
select p.id, 'calendario', '{"titulo": ""}'::jsonb, 10
  from public.paginas p
 where p.slug = 'calendario'
   and not exists (select 1 from public.blocos b where b.pagina_id = p.id and b.tipo = 'calendario');
