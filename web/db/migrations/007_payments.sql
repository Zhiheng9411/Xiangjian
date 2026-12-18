-- 0.50.0 deposit orders, mock refunds and escrow-style ledger.
-- Existing booking statuses stay unchanged; payment state is tracked separately.

ALTER TABLE kitchens ADD COLUMN IF NOT EXISTS deposit_mode text NOT NULL DEFAULT 'percent';
ALTER TABLE kitchens ADD COLUMN IF NOT EXISTS deposit_value integer NOT NULL DEFAULT 3000;

ALTER TABLE kitchens DROP CONSTRAINT IF EXISTS kitchens_deposit_mode_check;
ALTER TABLE kitchens ADD CONSTRAINT kitchens_deposit_mode_check
  CHECK (deposit_mode IN ('none','fixed','percent'));

ALTER TABLE kitchens DROP CONSTRAINT IF EXISTS kitchens_deposit_value_check;
ALTER TABLE kitchens ADD CONSTRAINT kitchens_deposit_value_check CHECK (
  (deposit_mode='none' AND deposit_value=0)
  OR (deposit_mode='fixed' AND deposit_value BETWEEN 1 AND 9999999)
  OR (deposit_mode='percent' AND deposit_value BETWEEN 1 AND 10000)
);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS deposit_amount_fen integer NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paid_amount_fen integer NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'none';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS pay_deadline timestamptz;

ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_payment_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_payment_status_check
  CHECK (payment_status IN ('none','due','paid','closed','refund_pending','refunded','partially_refunded'));

CREATE INDEX IF NOT EXISTS bookings_payment_due_idx
  ON bookings(pay_deadline) WHERE payment_status='due' AND status='pending';

CREATE TABLE IF NOT EXISTS payment_orders (
  id text PRIMARY KEY,
  order_no text NOT NULL UNIQUE,
  booking_id text NOT NULL UNIQUE REFERENCES bookings(id),
  guest_id text NOT NULL REFERENCES users(id),
  kind text NOT NULL DEFAULT 'deposit' CHECK (kind IN ('deposit','full')),
  amount_fen integer NOT NULL CHECK (amount_fen BETWEEN 1 AND 99999999),
  refunded_fen integer NOT NULL DEFAULT 0 CHECK (refunded_fen BETWEEN 0 AND amount_fen),
  fee_bps integer NOT NULL DEFAULT 1000 CHECK (fee_bps BETWEEN 0 AND 10000),
  platform_fee_fen integer NOT NULL DEFAULT 0 CHECK (platform_fee_fen BETWEEN 0 AND amount_fen),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','closed','refunding','refunded','partially_refunded')),
  settlement_status text NOT NULL DEFAULT 'none'
    CHECK (settlement_status IN ('none','held','settleable','settled','refunded','partially_refunded','retained')),
  provider text NOT NULL DEFAULT 'mock' CHECK (provider IN ('mock','wechat_ecommerce')),
  provider_trade_no text UNIQUE,
  idem_key text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  paid_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at>created_at)
);

CREATE INDEX IF NOT EXISTS payment_orders_guest_idx ON payment_orders(guest_id,created_at DESC);
CREATE INDEX IF NOT EXISTS payment_orders_due_idx
  ON payment_orders(expires_at) WHERE status='pending';

CREATE TABLE IF NOT EXISTS payment_refunds (
  id text PRIMARY KEY,
  refund_no text NOT NULL UNIQUE,
  order_id text NOT NULL REFERENCES payment_orders(id),
  booking_id text NOT NULL REFERENCES bookings(id),
  amount_fen integer NOT NULL CHECK (amount_fen BETWEEN 1 AND 99999999),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 100),
  status text NOT NULL DEFAULT 'succeeded' CHECK (status IN ('pending','succeeded','failed')),
  provider_refund_no text UNIQUE,
  idem_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_refunds_booking_idx ON payment_refunds(booking_id,created_at);

CREATE TABLE IF NOT EXISTS payment_events (
  id text PRIMARY KEY,
  order_id text REFERENCES payment_orders(id),
  provider text NOT NULL,
  event_type text NOT NULL,
  provider_event_id text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider,provider_event_id)
);

CREATE TABLE IF NOT EXISTS payment_ledger (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES payment_orders(id),
  booking_id text NOT NULL REFERENCES bookings(id),
  owner_id text REFERENCES users(id),
  kind text NOT NULL CHECK (kind IN ('charge','refund','cancellation_fee','platform_fee','owner_settled')),
  amount_fen integer NOT NULL CHECK (amount_fen>=0),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_ledger_order_idx ON payment_ledger(order_id,created_at);
CREATE INDEX IF NOT EXISTS payment_ledger_owner_idx ON payment_ledger(owner_id,created_at);
