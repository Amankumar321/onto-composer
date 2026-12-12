// Verify = render every row again and compare pixel hashes: with the first run (same browser),
// and with the golden hashes made by Node in CI (another machine and engine host), when they apply.
export interface VerifyRow {
  name: string;
  first: string | null;
  again: string | null;
  sameAsFirst: boolean;
  /** null = no golden for this row (edited preset or own CSV). */
  matchesGolden: boolean | null;
}

export function compareRuns(first: Record<string, string>, again: Record<string, string>, goldens: Record<string, string> | null): VerifyRow[] {
  return Object.keys(first).map((name) => {
    const a = again[name] ?? null;
    const g = goldens?.[name];
    return { name, first: first[name]!, again: a, sameAsFirst: a === first[name], matchesGolden: g === undefined ? null : a === g };
  });
}

export function summarize(rows: VerifyRow[]) {
  const withGolden = rows.filter((r) => r.matchesGolden !== null);
  return {
    rows: rows.length,
    sameAsFirst: rows.filter((r) => r.sameAsFirst).length,
    goldenChecked: withGolden.length,
    matchesGolden: withGolden.filter((r) => r.matchesGolden).length,
  };
}
