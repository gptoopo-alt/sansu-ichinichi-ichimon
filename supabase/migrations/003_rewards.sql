-- ごほうび動画の視聴記録。1日1行（study_date が主キー）なので、同じ日に2回は始められない。
create table public.rewards (
  study_date date primary key,
  video text not null,
  started_at timestamptz not null default now()
);
-- RLS を有効にしてポリシーを作らない = サイトからは直接読み書きできず、Edge Function（service role）だけが扱える
alter table public.rewards enable row level security;
