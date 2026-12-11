BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(386, 1);
CREATE TABLE IF NOT EXISTS bookings (
    id uuid PRIMARY KEY,
    meeting_type_id text NOT NULL REFERENCES meeting_types(id),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    CHECK (starts_at < ends_at),
    CONSTRAINT bookings_non_overlapping EXCLUDE USING gist (
        tstzrange(starts_at, ends_at, '[)') WITH &&
    )
);
COMMIT;
