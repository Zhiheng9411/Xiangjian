ALTER TABLE bookings DROP CONSTRAINT bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('pending','confirmed','completed','cancelled','rejected','expired'));
ALTER TABLE notifications DROP CONSTRAINT notifications_event_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_event_check
  CHECK (event IN ('pending','confirmed','completed','cancelled','rejected','expired'));

CREATE INDEX bookings_guest_history_idx ON bookings(guest_id,created_at DESC,id);
CREATE INDEX bookings_pending_idx ON bookings(guest_id,slot_id) WHERE status='pending';
CREATE INDEX kitchen_members_user_idx ON kitchen_members(user_id,kitchen_id);
CREATE INDEX slots_calendar_idx ON slots(date_local,start_minute,id) WHERE active;

-- Keep one counter per account. The first upload in a new hour resets it.
CREATE TABLE upload_usage (
  user_id text PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  hour_start bigint NOT NULL,
  files integer NOT NULL CHECK(files>0),
  bytes bigint NOT NULL CHECK(bytes>0)
);
