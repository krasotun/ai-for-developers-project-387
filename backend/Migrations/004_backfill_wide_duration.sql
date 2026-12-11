BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(386, 1);
-- Backfill after the schema transaction releases its exclusive table lock.
UPDATE meeting_types
SET duration_minutes_bigint = duration_minutes
WHERE duration_minutes_bigint IS NULL;
COMMIT;
