-- One order on its way through the other programs. Only the made-up shops do this, so it goes away with them after a day.
create table journeys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces on delete cascade,
  order_id uuid not null unique references orders on delete cascade,
  status text not null default 'READY' check (status in ('READY', 'RUNNING', 'STUCK', 'DONE')),
  -- The program whose cable the visitor pulled out.
  unplugged text check (unplugged in ('ORDERFLOW', 'INVOICEFLOW')),
  trace text not null,
  steps jsonb not null default '[]',
  spans jsonb not null default '[]',
  kept jsonb not null default '{}',
  invoice bytea,
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now()
);
create index on journeys (workspace_id, created_at desc);
