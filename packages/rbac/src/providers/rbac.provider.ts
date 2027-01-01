import {
  CACHE_PROVIDER,
  type Container,
  container as defaultContainer,
  eventBus,
  JOB_QUEUE,
  ServiceProvider,
} from "@vepr/core";
import { isDatabaseInitialized } from "@vepr/orm";
import { ActiveRecordAssignmentRepository } from "../assignments/active-record-assignment.repository.js";
import { ASSIGNMENT_REPOSITORY } from "../assignments/assignment.repository.js";
import { bindRbacContext } from "../context.js";
import type { RbacConfig } from "../contracts.js";
import {
  ActiveRecordRoleHierarchyRepository,
  ROLE_HIERARCHY_REPOSITORY,
} from "../hierarchy/role-hierarchy.repository.js";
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
      token: ASSIGNMENT_REPOSITORY,
      useClass: ActiveRecordAssignmentRepository,
      singleton: true,
    });

    this.container.register({
      token: ROLE_HIERARCHY_REPOSITORY,
      useClass: ActiveRecordRoleHierarchyRepository,
      singleton: true,
    });

    this.container.register({
      token: RbacService,
      useClass: RbacService,
      singleton: true,
    });
  }

  async boot(): Promise<void> {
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

    const rbac = await this.container.resolve<RbacService>(RbacService);
    bindRbacContext({ rbac });

    // Wire cache provider if available
    try {
      if (this.container.has(CACHE_PROVIDER)) {
        const cache = await this.container.resolve(CACHE_PROVIDER);
        rbac.setCacheProvider(
          cache,
          this.config?.cache?.enabled ?? true,
          this.config?.cache?.ttlSeconds,
        );
      }
    } catch {
      // cache optional
    }

    // Register JobQueue handler for cache invalidation if available
    try {
      if (this.container.has(JOB_QUEUE)) {
        const queue: any = await this.container.resolve(JOB_QUEUE);
        queue.registerHandler("rbac.cache.invalidate", async () => {
          const { invalidateRbacCache } = await import(
            "../cache/invalidation.js"
          );
          invalidateRbacCache();
        });
      }
    } catch {
      // queue optional
    }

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

    try {
      const auth = await import("@vepr/auth");
      if (typeof auth.registerIdentityAugmenter === "function") {
        auth.registerIdentityAugmenter("vepr:rbac", (user: any) =>
          rbac.coreRbacAugmenter(user),
        );
      }
    } catch {
      // optional
    }
  }
}
