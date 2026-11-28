create table splits (
  id text primary key,
  edit_token text not null,
  data jsonb not null,
  created_at timestamptz default now()
);
alter table splits enable row level security; -- server uses service key only
