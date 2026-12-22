-- Automatizador de Vendas Paleo — schema Supabase/Postgres
-- Rode no SQL Editor do Supabase. RLS ligado sem policies públicas:
-- só a service_role key (servidor) acessa. Nunca exponha essa chave no cliente.

create table if not exists mc_events (
  id text primary key,               -- idempotência: comment:<id> | message:<mid> | postback:...
  origin text not null,
  automation_id text,
  created_at timestamptz not null default now()
);

create table if not exists mc_attended (
  id bigint generated always as identity primary key,
  automation_id text not null,
  person_id text not null,           -- IGSID (id com escopo do app), não é username
  username text,
  origin text not null,              -- comment | dm | story_reply | story_mention | postback
  status text not null,              -- sent | gate_opened | exception | rate_limited | send_error
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists mc_attended_lookup
  on mc_attended (automation_id, person_id, status);
create index if not exists mc_attended_created on mc_attended (created_at desc);

create table if not exists mc_gate_state (
  automation_id text not null,
  person_id text not null,
  attempts int not null default 0,
  status text not null default 'pending',
  updated_at timestamptz not null default now(),
  primary key (automation_id, person_id)
);

alter table mc_events enable row level security;
alter table mc_attended enable row level security;
alter table mc_gate_state enable row level security;

-- Fase 2 (leads/métricas/ads): colunas de atribuição + KV genérico.
-- Idempotente: pode rodar de novo. Sem rodar, o caminho Supabase grava
-- atendido no formato antigo (fallback) e métricas/leads falham best-effort.
alter table mc_attended add column if not exists keyword text;
alter table mc_attended add column if not exists media_id text;
alter table mc_attended add column if not exists event_id text;
alter table mc_attended add column if not exists event_ts timestamptz;
create index if not exists mc_attended_media on mc_attended (media_id, created_at desc);

create table if not exists mc_kv (
  key text primary key,              -- sufixo após mc: (metrics:..., person:..., lead:..., ads:...)
  value text not null,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table mc_kv enable row level security;
