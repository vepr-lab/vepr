/** biome-ignore-all lint/suspicious/noExplicitAny: <ignore> */
import fs from "node:fs";
import path from "node:path";
import { AppError } from "../errors/app-error.js";
import { DEFAULT_CONFIG, type VeprConfig } from "./contracts.js";

let cachedConfig: VeprConfig | null = null;

/**
 * Loads the Vepr configuration from vepr.config.ts or vepr.config in the current working directory.
 * SERVER ONLY.
 */
export async function getVeprConfig(): Promise<VeprConfig> {
  // Prevent this from ever running on the client even if imported
  if (typeof window !== "undefined") {
    console.warn(
      "[vepr:config]",
      "getVeprConfig can only be called on the server.",
    );
    throw AppError.Internal("getVeprConfig can only be called on the server.");
  }

  // Use memory cache in production
  if (process.env.NODE_ENV === "production" && cachedConfig) {
    return cachedConfig;
  }

  const cwd = process.cwd();
  const configPathTS = path.join(cwd, "vepr.config.ts");
  const configPathMJS = path.join(cwd, "vepr.config.mjs");
  const configPathJS = path.join(cwd, "vepr.config.js");
  const configPathFallback = path.join(cwd, "vepr.config");

  let loadedConfig: Partial<VeprConfig> = {};

  try {
    // Dynamic import jiti only on server to avoid bundling issues
    const { createJiti } = await import("jiti");
    const jiti = createJiti(cwd, {
      fsCache: false,
      moduleCache: false,
    });

    if (fs.existsSync(configPathTS)) {
      const cacheBuster = `?t=${Date.now()}`;
      const imported: any = await jiti.import(
        `file://${configPathTS}${cacheBuster}`,
        {
          default: true,
        },
      );
      loadedConfig = imported.default || imported;
    } else if (fs.existsSync(configPathMJS)) {
      const imported: any = await jiti.import(configPathMJS, { default: true });
      loadedConfig = imported.default || imported;
    } else if (fs.existsSync(configPathJS)) {
      const imported: any = await jiti.import(configPathJS, { default: true });
      loadedConfig = imported.default || imported;
    } else if (fs.existsSync(configPathFallback)) {
      const imported: any = await jiti.import(configPathFallback, {
        default: true,
      });
      loadedConfig = imported.default || imported;
    }
  } catch (error) {
    console.warn(
      "[vepr:config]",
      "Could not load vepr.config.ts, using defaults.",
      error,
    );
  }

  const finalConfig = { ...DEFAULT_CONFIG, ...loadedConfig };

  if (process.env.NODE_ENV === "production") {
    cachedConfig = finalConfig;
  }

  return finalConfig;
}

export function clearVeprConfigCache(): void {
  cachedConfig = null;
}
