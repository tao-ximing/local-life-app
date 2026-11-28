-- Same ranges as lib/validation.ts (HEIGHT_RANGE / WEIGHT_RANGE). NOT VALID:
-- enforced for every new write, existing rows are not rejected retroactively.
ALTER TABLE profiles
  ADD CONSTRAINT profiles_height_range CHECK (height_cm IS NULL OR height_cm BETWEEN 50 AND 250) NOT VALID;
ALTER TABLE profiles
  ADD CONSTRAINT profiles_weight_range CHECK (weight_kg IS NULL OR weight_kg BETWEEN 20 AND 300) NOT VALID;
