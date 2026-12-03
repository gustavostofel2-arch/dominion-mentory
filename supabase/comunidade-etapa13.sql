-- Etapa 13: relógio do verificador da Agenda pelo próprio Supabase (grátis, não depende do plano da Vercel).
-- Chama o site de 5 em 5 minutos, das 7h às 23h59 (Brasília). Pode rodar mais de uma vez sem problema.
-- Se o endereço do seu site for outro, troque a URL abaixo.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  perform cron.unschedule('verificador-agenda');
exception when others then
  null; -- ainda não existia
end $$;

select cron.schedule(
  'verificador-agenda',
  '*/5 10-23,0-2 * * *', -- horário UTC = 7h às 23h59 em Brasília
  $$ select net.http_get(url := 'https://dominion-mentory-three.vercel.app/api/cron/notificar') $$
);

-- Conferir depois: deve listar 1 linha
select jobid, jobname, schedule, active from cron.job where jobname = 'verificador-agenda';
