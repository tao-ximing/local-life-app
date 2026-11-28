-- Classify fitness exercises whose type is missing or invalid, then lock the
-- column down. On databases that predate exercise_type, legacy rows arrive here
-- as NULL (schema.sql adds the column without a default). Rows that already
-- carry a valid type are never touched; previously a rule in schema.sql ran on
-- every start and flipped timed strength exercises (e.g. planks) to cardio.
UPDATE fitness_exercises
SET exercise_type = CASE
  WHEN COALESCE(duration_minutes, 0) > 0 AND repetitions IS NULL AND sets IS NULL THEN 'cardio'
  ELSE 'strength'
END
WHERE exercise_type IS NULL
   OR exercise_type NOT IN ('cardio', 'strength');

ALTER TABLE fitness_exercises ALTER COLUMN exercise_type SET DEFAULT 'strength';
ALTER TABLE fitness_exercises ALTER COLUMN exercise_type SET NOT NULL;
