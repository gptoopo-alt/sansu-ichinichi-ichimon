create table public.problems (
  id serial primary key,
  seq int not null unique,
  grade int not null check (grade in (4,5)),
  unit text not null,
  question text not null,
  expected_expression text not null,
  answer text not null,
  answer_unit text,
  hint text,
  explanation text not null,
  created_at timestamptz not null default now()
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  problem_id int not null references public.problems(id),
  study_date date not null,
  image_path text,
  expression_read text,
  answer_read text,
  expression_ok boolean,
  answer_ok boolean,
  feedback text,
  created_at timestamptz not null default now()
);
create index attempts_date_idx on public.attempts (study_date desc);

alter table public.problems enable row level security;
alter table public.attempts enable row level security;
create policy "problems readable" on public.problems for select to anon, authenticated using (true);
create policy "attempts readable" on public.attempts for select to anon, authenticated using (true);

insert into storage.buckets (id, name, public) values ('answers', 'answers', false);
