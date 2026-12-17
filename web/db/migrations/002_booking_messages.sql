CREATE TABLE booking_messages (
 id text PRIMARY KEY,
 booking_id text NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
 sender_id text NOT NULL REFERENCES users(id),
 body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booking_messages_timeline_idx ON booking_messages (booking_id,created_at,id);
