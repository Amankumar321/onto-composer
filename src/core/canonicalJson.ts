/** JSON with object keys sorted, so equal data always gives equal text (key order never matters). */
export function canonicalJson(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : val,
  );
}

/** What decides a preset's pixels: everything except its id and name. Goldens apply when this matches the demo's. */
export const demoKey = (preset: { id: string; name: string }) => {
  const { id: _id, name: _name, ...design } = preset;
  return canonicalJson(design);
};
