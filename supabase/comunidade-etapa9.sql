-- =====================================================================
-- DOMINION MENTORY | Etapa 9: saber quem abriu o app instalado na tela de início
-- Rode no SQL Editor do Supabase. Pode rodar de novo sem problema.
-- =====================================================================
alter table public.mentorados add column if not exists app_instalado_em timestamptz;
