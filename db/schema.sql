-- Idempotent DDL + seed-if-empty only. Runs on every app start via db/migrate.mjs.
-- One-time data changes (UPDATE/DELETE of existing rows) belong in db/migrations/.

CREATE TABLE IF NOT EXISTS schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  nickname TEXT NOT NULL,
  birthday DATE,
  height_cm INTEGER,
  weight_kg NUMERIC(5,1),
  city TEXT NOT NULL DEFAULT 'Melbourne',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT 'Melbourne';

CREATE TABLE IF NOT EXISTS cycle_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  cycle_length INTEGER NOT NULL,
  period_length INTEGER NOT NULL,
  last_period_start DATE NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS period_logs (
  id TEXT PRIMARY KEY,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS daily_records (
  record_date DATE PRIMARY KEY,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS diary_entries (
  record_date DATE PRIMARY KEY REFERENCES daily_records(record_date) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  mood TEXT NOT NULL DEFAULT '',
  status_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS diet_logs (
  record_date DATE PRIMARY KEY REFERENCES daily_records(record_date) ON DELETE CASCADE,
  breakfast TEXT NOT NULL DEFAULT '',
  lunch TEXT NOT NULL DEFAULT '',
  dinner TEXT NOT NULL DEFAULT '',
  snacks TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  calorie_low INTEGER,
  calorie_high INTEGER,
  calorie_summary TEXT NOT NULL DEFAULT '',
  calorie_method TEXT,
  calorie_updated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE diet_logs ADD COLUMN IF NOT EXISTS calorie_low INTEGER;
ALTER TABLE diet_logs ADD COLUMN IF NOT EXISTS calorie_high INTEGER;
ALTER TABLE diet_logs ADD COLUMN IF NOT EXISTS calorie_summary TEXT NOT NULL DEFAULT '';
ALTER TABLE diet_logs ADD COLUMN IF NOT EXISTS calorie_method TEXT;
ALTER TABLE diet_logs ADD COLUMN IF NOT EXISTS calorie_updated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS fitness_logs (
  record_date DATE PRIMARY KEY REFERENCES daily_records(record_date) ON DELETE CASCADE,
  summary TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  calorie_low INTEGER,
  calorie_high INTEGER,
  calorie_summary TEXT NOT NULL DEFAULT '',
  calorie_method TEXT,
  calorie_updated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fitness_exercises (
  id TEXT PRIMARY KEY,
  record_date DATE NOT NULL REFERENCES fitness_logs(record_date) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  exercise_type TEXT NOT NULL DEFAULT 'strength',
  repetitions INTEGER,
  sets INTEGER,
  duration_minutes INTEGER,
  calories_low INTEGER,
  calories_high INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS fitness_exercises_record_date_idx
  ON fitness_exercises(record_date);

-- Added nullable on purpose: on a database that predates this column, legacy rows
-- stay NULL so db/migrations/001 can classify them (cardio vs strength) before
-- the default and NOT NULL are applied.
ALTER TABLE fitness_exercises ADD COLUMN IF NOT EXISTS exercise_type TEXT;
ALTER TABLE fitness_exercises ADD COLUMN IF NOT EXISTS weight_kg TEXT;
ALTER TABLE fitness_exercises ADD COLUMN IF NOT EXISTS duration_seconds INTEGER;

CREATE TABLE IF NOT EXISTS fitness_calorie_formulas (
  normalized_name TEXT NOT NULL,
  exercise_type TEXT NOT NULL,
  display_name TEXT NOT NULL,
  met_value NUMERIC(5,2) NOT NULL,
  seconds_per_rep NUMERIC(6,2),
  rest_seconds_per_set NUMERIC(6,2),
  base_minutes NUMERIC(6,2),
  notes TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'ai',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (normalized_name, exercise_type),
  CHECK (exercise_type IN ('cardio', 'strength'))
);

CREATE TABLE IF NOT EXISTS global_todo_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS global_todo_items_sort_order_idx
  ON global_todo_items(sort_order);

CREATE TABLE IF NOT EXISTS weather_snapshots (
  weather_date DATE PRIMARY KEY,
  city TEXT NOT NULL,
  summary TEXT NOT NULL,
  temperature_low NUMERIC(5,1),
  temperature_high NUMERIC(5,1),
  source TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Current conditions and the place they were fetched for (v0.6). A snapshot is
-- reused only for the same date, the same coordinates and for 15 minutes.
ALTER TABLE weather_snapshots ADD COLUMN IF NOT EXISTS current_temperature NUMERIC(5,1);
ALTER TABLE weather_snapshots ADD COLUMN IF NOT EXISTS current_summary TEXT;
ALTER TABLE weather_snapshots ADD COLUMN IF NOT EXISTS latitude NUMERIC(6,2);
ALTER TABLE weather_snapshots ADD COLUMN IF NOT EXISTS longitude NUMERIC(6,2);

-- Where the weather is for. One row at most; without it lib/app-location.json
-- (Melbourne) is used. Coordinates are stored rounded to 2 decimals (~1 km).
CREATE TABLE IF NOT EXISTS weather_location (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name TEXT NOT NULL,
  latitude NUMERIC(6,2) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(6,2) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS uploaded_files (
  id TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  relative_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  bucket TEXT NOT NULL DEFAULT 'files',
  record_date DATE,
  entry_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE uploaded_files ADD COLUMN IF NOT EXISTS bucket TEXT NOT NULL DEFAULT 'files';
ALTER TABLE uploaded_files ADD COLUMN IF NOT EXISTS record_date DATE;
ALTER TABLE uploaded_files ADD COLUMN IF NOT EXISTS entry_type TEXT;

CREATE TABLE IF NOT EXISTS global_todo_state (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  version BIGINT NOT NULL DEFAULT 0
);

-- Fingerprint of the credentials the current sessions were issued under. When
-- AUTH_USERNAME / AUTH_PASSWORD change, every session is deleted (see
-- lib/server/session.ts), so restoring old credentials cannot revive them.
CREATE TABLE IF NOT EXISTS auth_state (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  credential_fp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  credential_fp TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS auth_sessions_expires_at_idx
  ON auth_sessions(expires_at);

CREATE INDEX IF NOT EXISTS uploaded_files_entry_idx
  ON uploaded_files(record_date, entry_type)
  WHERE bucket = 'entry';

INSERT INTO profiles (id, nickname, birthday, height_cm, weight_kg, city)
SELECT 1, 'Mori', DATE '1996-09-12', 164, 54.5, 'Melbourne'
WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE id = 1);

INSERT INTO cycle_settings (id, cycle_length, period_length, last_period_start)
SELECT 1, 28, 5, CURRENT_DATE - INTERVAL '9 days'
WHERE NOT EXISTS (SELECT 1 FROM cycle_settings WHERE id = 1);

INSERT INTO global_todo_state (id, version)
SELECT 1, 0
WHERE NOT EXISTS (SELECT 1 FROM global_todo_state WHERE id = 1);
