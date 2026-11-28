export type NavTab = "calendar" | "mine";
export type EntryType = "diary" | "diet" | "fitness";
export type CyclePhase = "menstrual" | "ovulationWindow" | "follicular" | "luteal";
export type EstimateMethod = "ai" | "formula" | "heuristic";
export type FitnessExerciseType = "cardio" | "strength";
export type FitnessFormulaSource = "ai" | "preset";

export interface Profile {
  nickname: string;
  birthday: string | null;
  heightCm: number | null;
  weightKg: number | null;
}

export interface CycleSettings {
  cycleLength: number;
  periodLength: number;
  lastPeriodStart: string;
}

export interface PeriodLog {
  id: string;
  startDate: string;
  endDate: string;
  createdAt: string;
}

export interface DiaryEntry {
  recordDate: string;
  title: string;
  content: string;
  mood: string;
  tags: string[];
}

export interface CalorieEstimate {
  low: number | null;
  high: number | null;
  summary: string;
  method: EstimateMethod | null;
  updatedAt?: string | null;
}

export interface DietLog {
  recordDate: string;
  breakfast: string;
  lunch: string;
  dinner: string;
  snacks: string;
  notes: string;
  calorieEstimate: CalorieEstimate | null;
}

export interface FitnessExercise {
  id: string;
  name: string;
  exerciseType: FitnessExerciseType;
  repetitions: number | null;
  sets: number | null;
  durationMinutes: number | null;
  weightKg: string | null;
  durationSeconds: number | null;
  caloriesLow: number | null;
  caloriesHigh: number | null;
}

export interface FitnessCalorieFormula {
  normalizedName: string;
  displayName: string;
  exerciseType: FitnessExerciseType;
  metValue: number;
  secondsPerRep: number | null;
  restSecondsPerSet: number | null;
  baseMinutes: number | null;
  notes: string;
  source: FitnessFormulaSource;
  createdAt: string;
  updatedAt: string;
}

export interface FitnessCalorieFormulaInput {
  normalizedName: string;
  displayName: string;
  exerciseType: FitnessExerciseType;
  metValue: number;
  secondsPerRep: number | null;
  restSecondsPerSet: number | null;
  baseMinutes: number | null;
  notes: string;
  source: FitnessFormulaSource;
}

export interface FitnessLog {
  recordDate: string;
  summary: string;
  notes: string;
  exercises: FitnessExercise[];
  calorieEstimate: CalorieEstimate | null;
}

export interface TodoItem {
  id: string;
  title: string;
  details: string;
  completed: boolean;
  sortOrder: number;
}

export interface UploadedFileItem {
  id: string;
  originalName: string;
  storedName: string;
  relativePath: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

export interface EntryMediaItem extends UploadedFileItem {
  entryType: EntryType;
  recordDate: string;
}

export interface DailyRecordDetail {
  date: string;
  diary: DiaryEntry | null;
  diet: DietLog | null;
  fitness: FitnessLog | null;
  /** Number of photos attached to each entry type on this day. */
  mediaCounts: Record<EntryType, number>;
}

export interface CalendarDay {
  date: string;
  label: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  hasEntry: boolean;
  cyclePhase: CyclePhase;
  isRecordedPeriod: boolean;
}

export interface WeatherSnapshot {
  /** Display name of the place (WeatherLocation.name). */
  city: string;
  weatherDate: string;
  /** The day's overall weather (Chinese text; localized for display). */
  summary: string;
  temperatureLow: number | null;
  temperatureHigh: number | null;
  /** Conditions at fetch time; null in snapshots saved before v0.6. */
  currentTemperature: number | null;
  currentSummary: string | null;
  latitude: number | null;
  longitude: number | null;
  source: string;
  updatedAt: string;
}

export interface WeatherLocation {
  name: string;
  latitude: number;
  longitude: number;
  /** True when nothing was chosen yet and the built-in default is used. */
  isDefault: boolean;
}
