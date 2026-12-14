import type { ProgramFile, LogFile } from "./programFile";

/** Request to transform spreadsheet content into program and log files. */
export interface TransformRequest {
  /** File name to identify the block (e.g., "block1.txt", "client.xlsx") */
  fileName: string;
  /** Raw text content of the spreadsheet (from sheet-to-text.py) or JSON file */
  content: string;
  /** Whether the file has results (log data) or just a plan */
  hasResults: boolean;
  /** Whether the file has planned sets/reps columns */
  hasPlannedData?: boolean;
  /** Training frequency: number of sessions per week (2-6) */
  sessionsPerWeek?: number;
  /** Weekdays for sessions (e.g., "Mon,Wed,Fri" or auto-detected) */
  weekdays?: string;
  /** Number of weeks in the file */
  weeks?: number;
  /** Training unit: "kg" or "lb" */
  unit?: "kg" | "lb";
  /** Client name or block identifier */
  clientName?: string;
  /** User preferences for how to handle ambiguous cases */
  preferences?: {
    /** Leave out warm-up sets from the log */
    skipWarmups?: boolean;
    /** Handle drop sets as individual sets */
    expandDropSets?: boolean;
    /** Use lower side reps for one-sided exercises */
    oneSidedDefault?: boolean;
    /** Fill null reps from logged range (instead of leaving null) */
    inferReps?: boolean;
  };
}

/** Response from file transformation. */
export interface TransformResponse {
  /** Status of the transformation */
  status: "success" | "error" | "partial";
  /** Error message if status is "error" */
  error?: string;
  /** Questions that need user confirmation before proceeding */
  questions?: TransformQuestion[];
  /** Transformed program file (ready to import) */
  program?: ProgramFile;
  /** Transformed log file (ready to import) */
  log?: LogFile;
  /** Additional information or warnings */
  notes?: string[];
  /** Suggested command to add dates if needed */
  dateCommand?: string;
  /** Summary of what was detected */
  summary?: {
    blockName: string;
    weeks: number;
    sessionsPerWeek: number;
    totalSessions: number;
    totalExercises: number;
    hasPlans: boolean;
    hasResults: boolean;
    dateRange?: { start: string; end: string };
  };
}

/** A question that needs user confirmation. */
export interface TransformQuestion {
  id: string;
  category: "unit" | "layout" | "dates" | "naming" | "ambiguity" | "prescription" | "muscle";
  priority: number;
  question: string;
  details: string;
  currentValue?: unknown;
  options: TransformOption[];
  default?: unknown;
}

export interface TransformOption {
  value: unknown;
  label: string;
  description?: string;
}

/** Validation result for detected structure. */
export interface FileStructure {
  layout: "week_per_sheet" | "session_per_row" | "week_in_rows" | "long_rows" | "unknown";
  hasHeaders: boolean;
  hasDateColumn: boolean;
  hasExerciseNames: boolean;
  hasPlannedData: boolean;
  hasResultsData: boolean;
  estimatedWeeks: number;
  estimatedSessions: number;
  estimatedExercises: number;
  warnings: string[];
  confidence: number; // 0-1
}

/** Validation error with location. */
export interface ValidationError {
  type: "schema" | "data" | "consistency";
  field?: string;
  row?: number;
  value?: unknown;
  message: string;
  severity: "error" | "warning";
}

/** Answers to transformation questions. */
export interface TransformAnswers {
  [questionId: string]: unknown;
}

/** Second stage: refined transformation with user answers. */
export interface TransformRefinedRequest extends TransformRequest {
  /** Answers to previous questions */
  answers: TransformAnswers;
  /** Whether the user confirmed they want to proceed */
  confirmed: boolean;
}

/** Detect structure of raw spreadsheet text. */
export function detectStructure(content: string): FileStructure {
  const lines = content.split("\n").slice(0, 50);
  const warnings: string[] = [];

  // Check for JSON first
  if (content.trim().startsWith("{")) {
    return {
      layout: "long_rows",
      hasHeaders: false,
      hasDateColumn: false,
      hasExerciseNames: true,
      hasPlannedData: false,
      hasResultsData: false,
      estimatedWeeks: 0,
      estimatedSessions: 0,
      estimatedExercises: 0,
      warnings: ["File appears to be JSON"],
      confidence: 0.9,
    };
  }

  // Look for patterns in text
  const hasDate = /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})|(\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2})/.test(content);
  const hasReps = /x\d+|reps|sets|rep/i.test(content);
  const hasWeight = /kg|lb|lbs|pounds|weight/i.test(content);
  const sessionsMatch = content.match(/(?:day|session|upper|lower|push|pull|legs)/gi) || [];
  const weekMatch = content.match(/week\s*\d+/gi) || [];

  const layout =
    weekMatch.length > 3 ? "week_per_sheet" : sessionsMatch.length > 10 ? "session_per_row" : weekMatch.length > 1 ? "week_in_rows" : "long_rows";

  return {
    layout,
    hasHeaders: /^[a-z\s]+\t/i.test(lines.join("\n")),
    hasDateColumn: hasDate,
    hasExerciseNames: sessionsMatch.length > 0,
    hasPlannedData: hasReps,
    hasResultsData: hasWeight && hasReps,
    estimatedWeeks: Math.max(1, weekMatch.length),
    estimatedSessions: sessionsMatch.length,
    estimatedExercises: Math.max(5, sessionsMatch.length),
    warnings,
    confidence: 0.5,
  };
}
