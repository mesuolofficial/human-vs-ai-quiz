-- Run once in the Neon SQL Editor (final round: show a question, host starts a 1 minute timer).
create table if not exists final_questions (
  id serial primary key,
  position int not null default 0,
  text text not null,
  active boolean not null default true
);
create table if not exists final_state (
  id int primary key default 1,
  phase text not null default 'idle', -- idle | question | running | timeup
  team_id int references teams(id) on delete set null,
  step int not null default 1,        -- 1 = first question of the pair, 2 = second (after a skip)
  seconds int not null default 60,
  ends_at timestamptz
);
insert into final_state (id) values (1) on conflict do nothing;

-- The 10 debate questions (the first 8 are switched on; change this in the admin page).
insert into final_questions (position, text, active)
select v.position, v.text, v.position <= 8
from (values
  (1, 'Is using AI for school assignments smart learning or academic dishonesty?'),
  (2, 'Should students be allowed to use AI for homework, or should it be completely banned?'),
  (3, 'Is AI making students more intelligent, or is it making them lazy and dependent?'),
  (4, 'Is using AI-generated answers a form of cheating, or is it a smart way to learn?'),
  (5, 'Should schools punish students for using AI, or should they teach students how to use it responsibly?'),
  (6, 'Is AI a reliable source of information, or can it mislead students with incorrect answers?'),
  (7, 'Will AI create more job opportunities in the future, or will it take jobs away from humans?'),
  (8, 'Should AI replace human teachers, or is human interaction necessary for effective learning?'),
  (9, 'Is AI technology fair to all students, or does it give an unfair advantage to wealthy students?'),
  (10, 'Should students depend on AI to solve problems, or should they develop their own thinking and problem-solving skills?')
) as v(position, text)
where not exists (select 1 from final_questions);
