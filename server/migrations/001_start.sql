create type role as enum ('ADMIN', 'STAFF', 'VIEWER');
create type order_status as enum ('DRAFT', 'CONFIRMED', 'PACKED', 'SENT', 'DELIVERED', 'CANCELLED', 'RETURNED');
create type move_kind as enum ('SEWN', 'RESERVED', 'RELEASED', 'SOLD', 'RETURNED', 'COUNTED');
create type cut_status as enum ('PLANNED', 'CUT', 'SEWN', 'CANCELLED');

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  -- What a parcel costs the customer, and the name below the answers.
  shipping numeric(10, 2) not null default 2.50 check (shipping >= 0), signature text not null default '',
  next_order integer not null default 101, next_cut integer not null default 1,
  is_demo boolean not null default false, is_waiting boolean not null default false,
  expires_at timestamptz, created_at timestamptz not null default now()
);
create table users (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces on delete cascade,
  email text not null, name text not null, password_hash text,
  role role not null default 'STAFF',
  verified_at timestamptz, created_at timestamptz not null default now()
);
create unique index users_email on users (lower(email)); create index users_workspace on users (workspace_id);
create table sessions (token_hash text primary key, user_id uuid not null references users on delete cascade, expires_at timestamptz not null, created_at timestamptz not null default now());
create index sessions_user on sessions (user_id);
create table links (
  token_hash text primary key, kind text not null check (kind in ('RESET', 'VERIFY', 'INVITE')),
  user_id uuid references users on delete cascade, workspace_id uuid references workspaces on delete cascade,
  email text, role role, expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now()
);
create index links_user on links (user_id); create index links_workspace on links (workspace_id);
create table api_keys (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade, user_id uuid not null references users on delete cascade,
  name text not null, key_hash text not null unique, start text not null, last_used_at timestamptz, created_at timestamptz not null default now()
);
create index api_keys_workspace on api_keys (workspace_id); create index api_keys_user on api_keys (user_id);

create table photos (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade, type text not null, bytes bytea not null, created_at timestamptz not null default now());
create index photos_workspace on photos (workspace_id);
create table fabrics (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade,
  name text not null, color text not null, hex text not null check (hex ~ '^#[0-9a-f]{6}$'), width integer not null check (width between 40 and 400),
  composition text not null default '', price numeric(10, 2) not null default 0 check (price >= 0), archived_at timestamptz, created_at timestamptz not null default now()
);
create index fabrics_workspace on fabrics (workspace_id);
create table products (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade,
  name text not null, pattern text not null, price numeric(10, 2) not null check (price >= 0), sizes text[] not null,
  -- Other words that customers use for it, notes in three languages, and body measures that differ from the table.
  words text[] not null default '{}', notes jsonb not null default '{}', care text[] not null default '{}', measures jsonb not null default '{}',
  photo_id uuid references photos on delete set null, archived_at timestamptz, created_at timestamptz not null default now()
);
create index products_workspace on products (workspace_id); create index products_photo on products (photo_id);
create table variants (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade, product_id uuid not null references products on delete cascade,
  fabric_id uuid references fabrics on delete no action deferrable initially deferred, color text not null, size text not null, sku text not null,
  on_hand integer not null default 0, reserved integer not null default 0, minimum integer not null default 0 check (minimum >= 0),
  is_active boolean not null default true, created_at timestamptz not null default now(),
  constraint stock_exists check (on_hand >= 0), constraint reserved_exists check (reserved >= 0 and reserved <= on_hand),
  unique (product_id, color, size), unique (workspace_id, sku)
);
create index variants_fabric on variants (fabric_id);
create table customers (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade,
  name text not null, phone text not null, city text not null default '', street text not null default '', created_at timestamptz not null default now(), unique (workspace_id, phone)
);
create table statements (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade,
  name text not null, parcels integer not null, paid numeric(12, 2) not null, missing numeric(12, 2) not null, at timestamptz not null default now()
);
create index statements_workspace on statements (workspace_id, at desc);
create table orders (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade,
  number integer not null, customer_id uuid not null references customers on delete no action deferrable initially deferred, status order_status not null default 'DRAFT',
  channel text not null, payment text not null default 'COD' check (payment in ('COD', 'PAID')), shipping numeric(10, 2) not null, total numeric(12, 2) not null,
  tracking text, note text, reason text, version integer not null default 1,
  -- When and how much the courier paid for a parcel with cash on delivery.
  settled_at timestamptz, settled_amount numeric(12, 2), statement_id uuid references statements on delete set null,
  created_at timestamptz not null default now(), sent_at timestamptz, changed_at timestamptz not null default now(), unique (workspace_id, number)
);
create index orders_workspace on orders (workspace_id, created_at desc); create index orders_status on orders (workspace_id, status); create index orders_customer on orders (customer_id); create index orders_statement on orders (statement_id);
create unique index orders_tracking on orders (workspace_id, upper(tracking));
create table order_items (
  order_id uuid not null references orders on delete cascade, position integer not null, variant_id uuid not null references variants on delete no action deferrable initially deferred,
  name text not null, color text not null, size text not null, quantity integer not null check (quantity between 1 and 1000), price numeric(10, 2) not null,
  returned integer not null default 0 check (returned >= 0 and returned <= quantity), return_reason text, primary key (order_id, variant_id)
);
create index order_items_variant on order_items (variant_id);
create table messages (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade,
  channel text not null, sender text not null, text text not null check (length(text) between 1 and 4000), external_id text,
  status text not null default 'OPEN' check (status in ('OPEN', 'ANSWERED', 'ORDERED', 'CLOSED')), order_id uuid references orders on delete set null, at timestamptz not null default now(), unique (workspace_id, external_id)
);
create index messages_workspace on messages (workspace_id, status, at desc); create index messages_order on messages (order_id);
create table rolls (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade, fabric_id uuid not null references fabrics on delete cascade,
  code text not null, lot text not null default '', place text not null default '', left_cm integer not null default 0 check (left_cm >= 0), created_at timestamptz not null default now(), unique (workspace_id, code)
);
create index rolls_fabric on rolls (fabric_id);
create table cuts (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces on delete cascade,
  number integer not null, fabric_id uuid not null references fabrics on delete cascade, roll_id uuid not null references rolls on delete cascade, status cut_status not null default 'PLANNED',
  width integer not null, length integer not null check (length > 0), rows_length integer not null, used real not null, placed jsonb not null,
  created_at timestamptz not null default now(), cut_at timestamptz, sewn_at timestamptz, unique (workspace_id, number)
);
create index cuts_fabric on cuts (fabric_id); create index cuts_roll on cuts (roll_id);
create table cut_items (cut_id uuid not null references cuts on delete cascade, position integer not null, variant_id uuid not null references variants on delete no action deferrable initially deferred, quantity integer not null check (quantity between 1 and 200), primary key (cut_id, variant_id));
create index cut_items_variant on cut_items (variant_id);

-- Clothes and fabric are only changed by writing down what happened. The trigger adds it to the stock and notes what was there afterwards.
create table moves (
  id bigint generated always as identity primary key, workspace_id uuid not null references workspaces on delete cascade, variant_id uuid not null references variants on delete cascade,
  kind move_kind not null, on_hand integer not null default 0, reserved integer not null default 0, on_hand_after integer not null, reserved_after integer not null,
  order_id uuid references orders on delete no action deferrable initially deferred, cut_id uuid references cuts on delete no action deferrable initially deferred,
  actor text not null, reason text, at timestamptz not null default now(),
  constraint kind_fits check (case kind when 'SEWN' then on_hand > 0 and reserved = 0 when 'RESERVED' then on_hand = 0 and reserved > 0 when 'RELEASED' then on_hand = 0 and reserved < 0 when 'SOLD' then on_hand < 0 and reserved = on_hand when 'RETURNED' then on_hand > 0 and reserved = 0 else on_hand <> 0 and reserved = 0 end)
);
create index moves_variant on moves (variant_id, id desc); create index moves_order on moves (order_id); create index moves_cut on moves (cut_id); create index moves_workspace on moves (workspace_id, id desc);
create table roll_moves (
  id bigint generated always as identity primary key, workspace_id uuid not null references workspaces on delete cascade, roll_id uuid not null references rolls on delete cascade,
  kind text not null check (kind in ('RECEIVED', 'CUT', 'MEASURED')), cm integer not null check (cm <> 0), left_after integer not null, cut_id uuid references cuts on delete no action deferrable initially deferred,
  actor text not null, reason text, at timestamptz not null default now()
);
create index roll_moves_roll on roll_moves (roll_id, id desc); create index roll_moves_cut on roll_moves (cut_id); create index roll_moves_workspace on roll_moves (workspace_id);
create function apply_move() returns trigger language plpgsql as $$
begin
  update variants set on_hand = on_hand + new.on_hand, reserved = reserved + new.reserved where id = new.variant_id and workspace_id = new.workspace_id returning on_hand, reserved into new.on_hand_after, new.reserved_after;
  if not found then raise exception 'This variant belongs to nobody here'; end if;
  return new;
end $$;
create trigger apply_move before insert on moves for each row execute function apply_move();
create function apply_roll_move() returns trigger language plpgsql as $$
begin
  update rolls set left_cm = left_cm + new.cm where id = new.roll_id and workspace_id = new.workspace_id returning left_cm into new.left_after;
  if not found then raise exception 'This roll belongs to nobody here'; end if;
  return new;
end $$;
create trigger apply_roll_move before insert on roll_moves for each row execute function apply_roll_move();
create function guard_stock() returns trigger language plpgsql as $$ begin raise exception 'Stock changes only through a move'; end $$;
create trigger guard_variants before update of on_hand, reserved on variants for each row when (pg_trigger_depth() = 0) execute function guard_stock();
create trigger guard_rolls before update of left_cm on rolls for each row when (pg_trigger_depth() = 0) execute function guard_stock();
create trigger guard_new_variants before insert on variants for each row when (new.on_hand <> 0 or new.reserved <> 0) execute function guard_stock();
create trigger guard_new_rolls before insert on rolls for each row when (new.left_cm <> 0) execute function guard_stock();
create function guard_history() returns trigger language plpgsql as $$ begin raise exception 'The history can’t be changed'; end $$;
create trigger guard_moves before update of variant_id, kind, on_hand, reserved, on_hand_after, reserved_after, at on moves for each row execute function guard_history();
create trigger guard_moves_delete before delete on moves for each row when (pg_trigger_depth() = 0) execute function guard_history();
create trigger guard_roll_moves before update of roll_id, kind, cm, left_after, at on roll_moves for each row execute function guard_history();
create trigger guard_roll_moves_delete before delete on roll_moves for each row when (pg_trigger_depth() = 0) execute function guard_history();

create table events (
  id bigint generated always as identity primary key, workspace_id uuid not null references workspaces on delete cascade,
  order_id uuid references orders on delete cascade, product_id uuid references products on delete cascade, cut_id uuid references cuts on delete cascade,
  user_id uuid references users on delete set null, actor text not null, kind text not null, message text not null, at timestamptz not null default now()
);
create index events_workspace on events (workspace_id, id desc); create index events_order on events (order_id); create index events_product on events (product_id); create index events_cut on events (cut_id);
