-- Run once in the Neon SQL Editor if you already ran schema_round.sql before.
alter table round_state add column if not exists screen_mode text not null default 'auto';
