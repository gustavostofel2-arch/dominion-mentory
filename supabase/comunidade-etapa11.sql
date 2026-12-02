-- =====================================================================
-- DOMINION MENTORY | Etapa 11: nome do botão do link nos eventos do calendário
-- Rode no SQL Editor do Supabase. Pode rodar de novo sem problema.
-- =====================================================================
alter table public.eventos add column if not exists link_texto text;
