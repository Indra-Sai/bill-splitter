-- Trip Bill Splitter schema.
-- Run this whole file in Supabase > SQL Editor.
-- WARNING: the three DROP lines delete ALL existing data (splits, admins, sessions).
-- Remove them if you ever want to re-run this without wiping data.

drop table if exists sessions cascade;
drop table if exists splits cascade;
drop table if exists admins cascade;

-- Admin accounts (email + password). Passwords are stored as scrypt hashes, never plain text.
create table admins (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  name          text not null default '',
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- Login sessions. Only a SHA-256 hash of the cookie token is stored.
create table sessions (
  token_hash text primary key,
  admin_id   uuid not null references admins(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_admin_idx on sessions(admin_id);

-- One row per trip/party split.
--   id          public id used in the view link  (/s/<id>)
--   edit_token  secret for the edit link (?key=...)
--   owner_id    admin account that owns it (null = created without logging in)
--   data        people + expenses as JSON
create table splits (
  id          text primary key,
  edit_token  text not null,
  owner_id    uuid references admins(id) on delete set null,
  name        text not null default '',
  data        jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index splits_owner_idx on splits(owner_id, updated_at desc);

-- The app talks to the database only from the server with the service key,
-- so lock the tables down for anyone using the public (anon) key.
alter table admins   enable row level security;
alter table sessions enable row level security;
alter table splits   enable row level security;
