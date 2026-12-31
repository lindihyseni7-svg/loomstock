-- The agent, WhatsApp and the workflows.
create table agents (
  workspace_id uuid primary key references workspaces on delete cascade,
  is_on boolean not null default true, sold_out text not null default 'TELL' check (sold_out in ('TELL', 'SEW')), most integer not null default 5 check (most between 1 and 100), days text not null default ''
);
create table lessons (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade, asks text[] not null check (cardinality(asks) > 0), says jsonb not null, created_at timestamptz not null default now());
create index lessons_workspace on lessons (workspace_id);
-- The keys of Meta are stored encrypted. Only the server that knows ENCRYPTION_KEY can read them.
create table lines (
  workspace_id uuid primary key references workspaces on delete cascade, phone_id text not null unique, phone text not null default '', token text not null, secret text not null, verify text not null,
  error text, connected_at timestamptz not null default now(), last_in_at timestamptz
);
create table chats (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade,
  contact text not null, name text not null default '', is_test boolean not null default false,
  mode text not null default 'AGENT' check (mode in ('AGENT', 'PERSON')), reason text, state jsonb not null,
  -- When the agent looks at it next. It waits a moment, because people write in several short messages.
  reply_at timestamptz, claimed_until timestamptz, last_in_at timestamptz, last_at timestamptz not null default now(), is_unread boolean not null default false, created_at timestamptz not null default now(),
  unique (workspace_id, contact)
);
create index chats_workspace on chats (workspace_id, last_at desc); create index chats_due on chats (reply_at) where reply_at is not null;
create table said (
  id bigint generated always as identity primary key, workspace_id uuid not null references workspaces on delete cascade, chat_id uuid not null references chats on delete cascade,
  by text not null check (by in ('CUSTOMER', 'AGENT', 'PERSON', 'FLOW')), who text not null default '', text text not null, photo_id uuid references photos on delete set null,
  -- A message that Meta approved, for people who were silent for more than a day.
  template jsonb, external_id text, state text not null default 'NEW' check (state in ('NEW', 'SENT', 'DELIVERED', 'READ', 'FAILED')), error text, is_read_by_agent boolean not null default false,
  intent text, why text[] not null default '{}', at timestamptz not null default now()
);
create unique index said_external on said (workspace_id, external_id) where external_id is not null; create index said_chat on said (chat_id, id); create index said_due on said (id) where state = 'NEW' and by <> 'CUSTOMER';
create table wishes (chat_id uuid not null references chats on delete cascade, variant_id uuid not null references variants on delete cascade, at timestamptz not null default now(), told_at timestamptz, primary key (chat_id, variant_id));
create index wishes_variant on wishes (variant_id) where told_at is null;
-- The same answer can't write an order twice, not even when the server stops in the middle.
alter table orders add column source_key text; create unique index orders_source on orders (workspace_id, source_key) where source_key is not null;

create table flows (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade, name text not null, is_on boolean not null default false,
  event text, graph jsonb not null, secret text not null default encode(sha256(gen_random_uuid()::text::bytea || gen_random_uuid()::text::bytea), 'hex'), last_day date, created_at timestamptz not null default now(), changed_at timestamptz not null default now()
);
create index flows_workspace on flows (workspace_id, created_at);
-- Written in the same transaction as the change itself. So nothing that happened is forgotten, and nothing starts that didn't happen.
create table signals (id bigint generated always as identity primary key, workspace_id uuid not null references workspaces on delete cascade, event text not null, about jsonb not null, at timestamptz not null default now());
create table runs (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade, flow_id uuid not null references flows on delete cascade,
  signal_id bigint, chat_id uuid references chats on delete cascade, order_id uuid references orders on delete cascade, facts jsonb not null, graph jsonb not null,
  status text not null default 'RUNNING' check (status in ('RUNNING', 'WAITING', 'DONE', 'STOPPED', 'FAILED')), node text not null, due_at timestamptz, claimed_until timestamptz, tries integer not null default 0,
  created_at timestamptz not null default now(), ended_at timestamptz
);
create index runs_due on runs (due_at) where status in ('RUNNING', 'WAITING'); create index runs_flow on runs (flow_id, created_at desc); create index runs_chat on runs (chat_id) where status = 'WAITING'; create index runs_order on runs (order_id);
create unique index runs_once on runs (flow_id, signal_id, chat_id) nulls not distinct where signal_id is not null;
create table steps (id bigint generated always as identity primary key, run_id uuid not null references runs on delete cascade, node text not null, result text not null, detail text not null default '', at timestamptz not null default now());
create index steps_run on steps (run_id, id);
