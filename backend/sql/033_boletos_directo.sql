-- Cómo va cada boleto durante el partido (lo rellena /api/avisos-directo):
-- {"sel": [{"v": true|false|"nula"|null, "n": "nota"}], "cuota": cuota recalculada
--  si alguna parte no cuenta, "ganado_desde": cuándo quedó ganado, "en": hora}
alter table public.boletos add column if not exists directo jsonb;
