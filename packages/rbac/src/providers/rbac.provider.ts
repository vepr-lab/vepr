import {
  type Container,
  container as defaultContainer,
  eventBus,
  ServiceProvider,
} from "@vepr/core";
import { isDatabaseInitialized } from "@vepr/orm";
import { bindRbacContext } from "../context.js";
import type { RbacConfig } from "../contracts.js";
import { runRbacMigrations } from "../migrations/index.js";
import {
  ActiveRecordPermissionRepository,
  PERMISSION_REPOSITORY,
} from "../permissions/index.js";
import { RbacService } from "../rbac.service.js";
import { ActiveRecordRoleRepository, ROLE_REPOSITORY } from "../roles/index.js";

export class RbacServiceProvider extends ServiceProvider {
  private config?: RbacConfig;

  constructor(container?: Container, config?: RbacConfig) {
    super(container ?? defaultContainer);
    this.config = config;
  }

  register(): void {
    this.container.register({
      token: ROLE_REPOSITORY,
      useClass: ActiveRecordRoleRepository,
      singleton: true,
    });

    this.container.register({
      token: PERMISSION_REPOSITORY,
      useClass: ActiveRecordPermissionRepository,
      singleton: true,
    });

    this.container.register({
      token: RbacService,
      useClass: RbacService,
      singleton: true,
    });
  }

  async boot(): Promise<void> {
    // 1. Database migrations (when enabled and database is connected)
    const shouldMigrate = this.config?.autoMigrate ?? true;
    if (
      process.env.VEPR_CLI !== "1" &&
      shouldMigrate &&
      isDatabaseInitialized()
    ) {
      try {
        await runRbacMigrations();
      } catch (error: any) {
        console.error(
          "[vepr:rbac]",
          "Failed to run RBAC database migrations during boot:",
          error.message,
        );
      }
    }

    // 2. Resolve RbacService and bind singleton RBAC context
    const rbac = await this.container.resolve<RbacService>(RbacService);
    bindRbacContext({ rbac });

    // 3. Assign default role on user creation if enabled
    const shouldAssignDefaultRole = this.config?.assignDefaultRole ?? true;
    if (shouldAssignDefaultRole) {
      const defaultRole = this.config?.defaultRole;
      eventBus.subscribe(
        "system:auth:user-created",
        "vepr:rbac:default-role",
        async (event: { payload?: { userId?: string } }) => {
          if (event?.payload?.userId) {
            await rbac.assignDefaultRole(event.payload.userId, defaultRole);
          }
        },
      );
    }

    // 4. Optional integration with @vepr/auth identity augmentation
    try {
      const auth = await import("@vepr/auth");
      if (typeof auth.registerIdentityAugmenter === "function") {
        auth.registerIdentityAugmenter("vepr:rbac", (user) =>
          rbac.coreRbacAugmenter(user),
        );
      }
    } catch {
      // @vepr/auth is an optional peer dependency; standalone RBAC works without it
    }
  }
}
