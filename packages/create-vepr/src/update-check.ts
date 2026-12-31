function parseSemver(version: string): [number, number, number] | null {
  const clean = version.trim().replace(/^v/, "").split("-")[0] ?? "";
  const parts = clean.split(".").map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0)) {
    return null;
  }
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/**
 * Returns `true` when `latest` is strictly newer than `current` (major.minor.patch).
 */
export function isNewerVersion(current: string, latest: string): boolean {
  const a = parseSemver(current);
  const b = parseSemver(latest);
  if (!a || !b) return false;

  for (let i = 0; i < 3; i++) {
    const cur = a[i] ?? 0;
    const nxt = b[i] ?? 0;
    if (nxt > cur) return true;
    if (nxt < cur) return false;
  }
  return false;
}

export type UpdateCheckerFn = () => Promise<string | null>;

/**
 * Queries the npm registry for the latest version of `packageName`.
 * Never throws; returns `null` when offline, timed out, or already up to date.
 */
export async function checkForUpdate(
  packageName: string,
  currentVersion: string,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  if (process.env.CI || process.env.VEPR_NO_UPDATE_CHECK === "1") {
    return null;
  }

  try {
    const res = await fetcher(
      `https://registry.npmjs.org/${encodeURIComponent(packageName)}/latest`,
      {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(1500),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: unknown };
    if (typeof data.version !== "string") return null;
    return isNewerVersion(currentVersion, data.version) ? data.version : null;
  } catch {
    return null;
  }
}
