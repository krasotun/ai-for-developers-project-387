BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(386, 1);
ALTER TABLE meeting_types
ADD COLUMN IF NOT EXISTS duration_minutes_bigint bigint
CHECK (duration_minutes_bigint BETWEEN 1 AND 2147483647);
COMMIT;
