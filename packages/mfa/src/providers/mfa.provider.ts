import {
  type Container,
  container as defaultContainer,
  eventBus,
  ServiceProvider,
} from "@vepr/core";
import { isDatabaseInitialized } from "@vepr/orm";
import { PasskeyDriver } from "../drivers/passkey.driver.js";
import { TotpDriver } from "../drivers/totp.driver.js";
import { MfaService } from "../mfa.service.js";
import { runMfaMigrations } from "../migrations/index.js";
import { MFA_CONFIG, MFA_SERVICE } from "../tokens.js";

export class MfaServiceProvider extends ServiceProvider {
  private config?: any;

  constructor(container?: Container, config?: any) {
    super(container ?? defaultContainer);
    this.config = config;
  }

  register(): void {
    this.container.register({
      token: MFA_CONFIG,
      useValue: this.config ?? {},
      singleton: true,
    });
    this.container.register({
      token: MFA_SERVICE,
      useFactory: () => new MfaService(this.config ?? {}),
      singleton: true,
    });
  }

  async boot(): Promise<void> {
    const cfg = this.config ?? {};
    if (
      process.env.VEPR_CLI !== "1" &&
      (cfg.autoMigrate ?? true) &&
      isDatabaseInitialized()
    ) {
      try {
        await runMfaMigrations();
      } catch (e: any) {
        console.error(
          "[vepr:mfa]",
          "Failed to run MFA migrations:",
          e?.message,
        );
      }
    }

    const service = await this.container.resolve<MfaService>(MFA_SERVICE);
    service.config = cfg;

    // Wire optional secret cipher from @vepr/auth (or ENCRYPTION_KEY) for TOTP secrets.
    try {
      const auth = await import("@vepr/auth");
      let cipher: any = null;
      try {
        cipher = await this.container.resolve(auth.SECRET_CIPHER);
      } catch {
        cipher = null;
      }
      if (!cipher && process.env.ENCRYPTION_KEY) {
        try {
          const { AesSecretCipher } = auth;
          cipher = new AesSecretCipher();
        } catch {
          cipher = null;
        }
      }
      if (cipher) service.secretCipher = cipher;
    } catch {
      // @vepr/auth not available; fall back to base64 encoding
    }

    // register drivers based on config
    const driversCfg = cfg.drivers ?? {};
    if (driversCfg.totp?.enabled !== false) {
      const d = new TotpDriver();
      await d.initialize({
        container: this.container,
        config: driversCfg.totp ?? {},
      });
      service.driverRegistry.register(d);
    }
    if (driversCfg.passkey?.enabled) {
      const d = new PasskeyDriver();
      await d.initialize({
        container: this.container,
        config: driversCfg.passkey ?? {},
      });
      service.driverRegistry.register(d);
    }

    // policy providers from config
    if (Array.isArray(cfg.policies)) {
      for (const p of cfg.policies) {
        try {
          service.policyRegistry.register(p);
        } catch {
          // ignore duplicates
        }
      }
    }

    // Default policy provider: required only if cfg.required === true
    const { MfaPolicyProviderImpl } = await import(
      "../policy/default-policy-provider.js"
    );
    service.policyRegistry.register(new MfaPolicyProviderImpl(cfg));

    // invalidate verifications on session revocation
    eventBus.subscribe(
      "system:auth:session-revoked",
      "vepr:mfa:session-revoked",
      async (event: any) => {
        const sessionId = event?.payload?.sessionId;
        if (sessionId)
          await service.verifications.invalidateBySession(sessionId);
      },
    );
  }
}
