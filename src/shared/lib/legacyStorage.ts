/**
 * One-time VIGIA → WindGuard localStorage migration. Runs before any store
 * module initializes (this module is the first import in main.tsx), so
 * existing users keep their session and UI preferences across the rebrand.
 */
const RENAMES: ReadonlyArray<[oldKey: string, newKey: string]> = [
  ['vigia-ui', 'windguard-ui'],
  ['vigia-session', 'windguard-session'],
];

try {
  for (const [oldKey, newKey] of RENAMES) {
    const legacy = localStorage.getItem(oldKey);
    if (legacy !== null && localStorage.getItem(newKey) === null) {
      localStorage.setItem(newKey, legacy);
    }
    localStorage.removeItem(oldKey);
  }
} catch {
  /* storage unavailable (private mode quota, etc.) — nothing to migrate */
}

export {};
