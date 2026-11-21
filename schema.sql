-- Run this once in the Neon SQL Editor.
create table if not exists settings (
  id int primary key default 1,
  duration_seconds int not null default 300,
  quiz_open boolean not null default false,
  shuffle_options boolean not null default false,
  show_review boolean not null default true,
  one_device boolean not null default true
);
insert into settings (id) values (1) on conflict do nothing;

create table if not exists teams (
  id serial primary key,
  name text not null,
  username text unique not null,
  password text not null,
  session_token text,
  status text not null default 'not_started',
  started_at timestamptz,
  ends_at timestamptz,
  finished_at timestamptz,
  question_order jsonb,
  current_index int not null default 0
);

create table if not exists questions (
  id serial primary key,
  position int not null default 0,
  text text not null,
  options jsonb not null,
  correct_index int not null,
  image_url text
);

create table if not exists answers (
  team_id int not null references teams(id) on delete cascade,
  question_id int not null references questions(id) on delete cascade,
  selected_index int,
  is_correct boolean,
  submitted boolean not null default false,
  answered_at timestamptz not null default now(),
  primary key (team_id, question_id)
);
