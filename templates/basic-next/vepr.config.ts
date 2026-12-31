import type { VeprConfig } from "@vepr/core";

const config: VeprConfig = {
  debug: false,
  envSchema: {
    safeParse(input: unknown) {
      const env = (input ?? {}) as Record<string, unknown>;
      const issues: Array<{ path: string[]; message: string }> = [];

      if (
        typeof env.DATABASE_URL !== "string" ||
        env.DATABASE_URL.trim() === ""
      ) {
        issues.push({
          path: ["DATABASE_URL"],
          message: "DATABASE_URL is required.",
        });
      }

      if (
        typeof env.ENCRYPTION_KEY !== "string" ||
        env.ENCRYPTION_KEY.trim().length < 16
      ) {
        issues.push({
          path: ["ENCRYPTION_KEY"],
          message: "ENCRYPTION_KEY must be at least 16 characters.",
        });
      }

      return issues.length === 0
        ? { success: true }
        : { success: false, error: { issues } };
    },
  },
};

export default config;
