-- =====================================================================
-- DOMINION MENTORY | Etapa 8: acessos (Last Link) e admins ativos
-- Rode DEPOIS das etapas anteriores. Cole no SQL Editor e clique em Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- 1) Registro de tudo que a Last Link envia (para acompanhar e ajustar) ---
create table if not exists public.webhook_eventos (
  id           uuid primary key default gen_random_uuid(),
  recebido_em  timestamptz not null default now(),
  origem       text not null default 'lastlink',
  evento       text,
  email        text,
  acao         text,          -- ativou | desativou | ignorado | erro
  detalhe      text,
  payload      jsonb
);
create index if not exists webhook_eventos_data_idx on public.webhook_eventos (recebido_em desc);
alter table public.webhook_eventos enable row level security;
revoke all on public.webhook_eventos from anon, authenticated;

-- 2) Os admins entram como mentorados ATIVOS (sem isso o login deles é recusado) ---
insert into public.mentorados (email, nome, ativo, observacao)
select a.email, null, true, 'Admin'
  from public.admins a
on conflict (email) do update set ativo = true;
