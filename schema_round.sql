-- Run this once in the Neon SQL Editor (new tables for the "Spot the AI image" round).
create table if not exists round_images (
  token text primary key,
  mime text not null,
  data bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists round_pairs (
  id serial primary key,
  team_id int references teams(id) on delete cascade, -- null = sample pair shown before the round
  qno int not null,
  tok_l text not null,
  tok_r text not null,
  ai_pos text not null check (ai_pos in ('L','R')),
  note text
);
create unique index if not exists round_pairs_uq on round_pairs (coalesce(team_id, 0), qno);

create table if not exists round_state (
  id int primary key default 1,
  phase text not null default 'idle', -- idle | sample | question | explain | reveal | done
  sample_no int not null default 1,
  sample_revealed boolean not null default false,
  qno int not null default 0,
  started_at timestamptz,
  ends_at timestamptz,
  select_seconds int not null default 60,
  explain_seconds int not null default 60,
  max_marks int not null default 10,
  screen_mode text not null default 'auto' -- big screen: auto | quiz | round | board
);
insert into round_state (id) values (1) on conflict do nothing;

create table if not exists round_answers (
  team_id int not null references teams(id) on delete cascade,
  qno int not null,
  chosen text check (chosen in ('L','R')),
  submitted boolean not null default false,
  marks numeric(5,1),
  updated_at timestamptz not null default now(),
  primary key (team_id, qno)
);
