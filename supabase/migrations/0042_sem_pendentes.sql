-- =====================================================================
-- CGA — migration 0042: fim do estado "pendente" nas reservas
-- =====================================================================
-- Desde a 0030 ninguém aprova reserva: ela nasce confirmada. As pendentes
-- que sobraram de antes (e as que o cron ainda confirmaria quando o horário
-- chegasse) passam agora a confirmadas, e o app deixa de mostrar o estado
-- "Pendente", o filtro e o botão "reservas para confirmar".
-- Idempotente: rodar de novo não muda nada.
-- =====================================================================

update public.agendamentos
   set status = 'confirmado'
 where status = 'pendente';
