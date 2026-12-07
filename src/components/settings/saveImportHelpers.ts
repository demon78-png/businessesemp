export interface SaveImportPreview {
  valid: boolean;
  error: string | null;
  versionLabel: string;
  cash: number;
  lifetimeEarnings: number;
  prestigePoints: number;
  businessesOwned: number;
}

function toFiniteNonNeg(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : 0;
}

/**
 * Parses and summarizes an imported JSON save string before confirming overwrite.
 * Rejects non-JSON or non-object payloads without touching localStorage.
 */
export function inspectSaveImportPayload(jsonText: string): SaveImportPreview {
  const trimmed = jsonText.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Paste valid save JSON before importing.',
      versionLabel: '',
      cash: 0,
      lifetimeEarnings: 0,
      prestigePoints: 0,
      businessesOwned: 0,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        valid: false,
        error: 'Save JSON must be a valid object.',
        versionLabel: '',
        cash: 0,
        lifetimeEarnings: 0,
        prestigePoints: 0,
        businessesOwned: 0,
      };
    }

    const version = parsed.version === 2 ? 'v2 Save' : 'Legacy / Custom Save';
    const rawBusinesses = parsed.businesses;
    let businessesOwned = 0;
    if (rawBusinesses && typeof rawBusinesses === 'object' && !Array.isArray(rawBusinesses)) {
      for (const entry of Object.values(rawBusinesses as Record<string, unknown>)) {
        if (typeof entry === 'number') {
          businessesOwned += Math.max(0, Math.floor(toFiniteNonNeg(entry)));
        } else if (entry && typeof entry === 'object') {
          businessesOwned += Math.max(
            0,
            Math.floor(toFiniteNonNeg((entry as { owned?: unknown }).owned))
          );
        }
      }
    }

    return {
      valid: true,
      error: null,
      versionLabel: version,
      cash: toFiniteNonNeg(parsed.cash),
      lifetimeEarnings: toFiniteNonNeg(parsed.lifetimeEarnings),
      prestigePoints: Math.floor(toFiniteNonNeg(parsed.prestigePoints)),
      businessesOwned,
    };
  } catch {
    return {
      valid: false,
      error: 'Invalid JSON syntax. Current save untouched.',
      versionLabel: '',
      cash: 0,
      lifetimeEarnings: 0,
      prestigePoints: 0,
      businessesOwned: 0,
    };
  }
}
