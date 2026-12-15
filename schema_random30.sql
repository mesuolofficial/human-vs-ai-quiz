-- Run once in the Neon SQL Editor: each team gets 30 random questions from the bank.
alter table settings add column if not exists questions_per_team int not null default 30;
update settings set questions_per_team = 30 where id = 1;
