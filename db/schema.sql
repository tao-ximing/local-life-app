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

ALTER TABLE fitness_exercises ADD COLUMN IF NOT EXISTS exercise_type TEXT NOT NULL DEFAULT 'strength';
ALTER TABLE fitness_exercises ADD COLUMN IF NOT EXISTS weight_kg TEXT;
ALTER TABLE fitness_exercises ADD COLUMN IF NOT EXISTS duration_seconds INTEGER;

UPDATE fitness_exercises
SET exercise_type = CASE
  WHEN COALESCE(duration_minutes, 0) > 0
    AND repetitions IS NULL
    AND sets IS NULL
    THEN 'cardio'
  ELSE 'strength'
END
WHERE exercise_type IS NULL
   OR exercise_type NOT IN ('cardio', 'strength')
   OR (
     exercise_type = 'strength'
     AND COALESCE(duration_minutes, 0) > 0
     AND repetitions IS NULL
     AND sets IS NULL
   );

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

INSERT INTO profiles (id, nickname, birthday, height_cm, weight_kg, city)
SELECT 1, 'Mori', DATE '1996-09-12', 164, 54.5, 'Melbourne'
WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE id = 1);

INSERT INTO cycle_settings (id, cycle_length, period_length, last_period_start)
SELECT 1, 28, 5, CURRENT_DATE - INTERVAL '9 days'
WHERE NOT EXISTS (SELECT 1 FROM cycle_settings WHERE id = 1);

DELETE FROM todo_items WHERE id IN ('seed-todo-1', 'seed-todo-2', 'seed-todo-3');

DELETE FROM plant_journals
WHERE plant_name = 'Balcony Tomato'
  AND stage = 'Sprouting'
  AND actions = '["Watered","Rotated Pot"]'::jsonb
  AND notes = 'New leaves opened after the morning sun. Soil still holds moisture well.';

DELETE FROM diet_logs
WHERE breakfast = 'Greek yogurt, blueberries, warm tea'
  AND lunch = 'Chicken salad with avocado'
  AND dinner = 'Miso soup, rice, sauteed greens'
  AND snacks = 'Almonds and an apple'
  AND notes = 'Ate a little earlier than usual and felt lighter.';
