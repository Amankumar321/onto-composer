// Problems are data: returned with every render, never thrown.

export const ISSUE_CODES = {
  missing_input: "error",
  wrong_input_type: "error",
  unknown_input: "error",
  missing_font: "error",
  asset_missing: "error",
  asset_unreadable: "error",
  text_overflow: "error",
  missing_glyphs: "error",
  image_upscaled: "warning",
} as const;

export type IssueCode = keyof typeof ISSUE_CODES;
export type Severity = (typeof ISSUE_CODES)[IssueCode];

export interface Issue {
  severity: Severity;
  code: IssueCode;
  message: string;
  layerId?: string;
  inputKey?: string;
}

/** What layer code returns; the pipeline adds severity and layerId. */
export interface IssueDraft {
  code: IssueCode;
  message: string;
  inputKey?: string;
}

export function issue(code: IssueCode, message: string, extra: { layerId?: string; inputKey?: string } = {}): Issue {
  return { severity: ISSUE_CODES[code], code, message, ...extra };
}

/** The one rule used by export and batch: nothing ships with an error. */
export function canShip(result: { issues: readonly Issue[] }): boolean {
  return !result.issues.some((i) => i.severity === "error");
}
