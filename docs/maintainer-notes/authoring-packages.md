# Authoring packages in the Vepr ecosystem

This guide is a practical walkthrough for developers building a new package
(`@vepr/*`) or extending an existing one within the Vepr monorepo.

---

## 1. Anatomy of a Vepr package (functional structure)

All `@vepr/*` packages follow a **functional (feature-based) structure**. Code is organized by capability or domain feature rather than technical layers, so types, services, repositories, and ORM models for a given feature live together.

### Standard layout conventions

- **`index.ts`**: Public API barrel for the package.
- **`composition.ts`**: `ApplicationBuilder` module augmentation (`with<Feature>()`).
- **`contracts.ts`** (optional): Main port interfaces and IoC `Token<T>` definitions for packages centered around a single port (for example, `cache`, `mail`, `storage`).
- **`providers/`**: `ServiceProvider` wiring (`register()`, `boot()`, `shutdown()`, `commands()`).
- **Feature directories** (for example, `users/`, `sessions/`, `events/`, `config/`): Self-contained feature modules grouping types, policies, services, repositories, and ORM models (for example, `sessions/session.model.ts`).
- **`drivers/`** (optional): Backend, storage, or transport implementations of the package's own port (for example, `MemoryCache`, `RedisCache`, `S3Storage`, `NodemailerMail`, `DatabaseQueue`).
- **`adapters/`** (optional): Integrations with external frameworks and runtimes (for example, `next/`, `react/`, `hono/`).
- **`migrations/`** (optional): Database migrations exposed via the `./migrations` subpath export.
- **`models/`** (optional barrel): When a package exposes `./models`, `src/models/index.ts` collects and re-exports models from their feature directories.
- **`commands/`** (optional): Console commands registered with `@vepr/core/cli`.

```
packages/my-service/
├── src/
│   ├── index.ts                 # Public API barrel
│   ├── composition.ts           # ApplicationBuilder augmentation
│   ├── contracts.ts             # Port interfaces and Token<T> definitions
│   ├── feature-a/               # Feature module (types, service, repo, model)
│   │   ├── index.ts
│   │   ├── feature-a.model.ts
│   │   ├── feature-a.service.ts
│   │   └── types.ts
│   ├── drivers/                 # Port implementations (memory, redis, sql, s3)
│   │   ├── index.ts
│   │   └── my-service.driver.ts
│   ├── adapters/                # External framework integrations (next, react, hono)
│   │   └── next/
│   ├── models/                  # Re-export barrel for ./models (if exposed)
│   │   └── index.ts
│   ├── migrations/              # Database migrations (if persisted)
│   │   └── 0001_init.ts
│   ├── commands/                # Optional @vepr/core/cli commands
│   └── providers/               # ServiceProvider wiring
│       ├── index.ts
│       └── my-service.provider.ts
├── tests/
│   ├── my-service.test.ts       # Unit tests
│   └── integration.test.ts      # Container and lifecycle tests
├── dist/                        # Compiled JavaScript and TypeScript declaration files
├── package.json                 # Manifest with subpath exports and versioned dependencies
└── tsconfig.json                # Strict TypeScript configuration
```

### Module format and import rules

1. **Pure ESM (`"type": "module"`):** All Vepr packages are distributed as
   ECMAScript Modules. CommonJS is not supported.
2. **Explicit `.js` extensions:** In TypeScript source files under `src/`, all
   relative imports must use the `.js` extension (for example, `import { foo } from "./foo.js";`),
   matching Node.js native ESM module resolution.
3. **No circular imports:** Ensure barrel files (`index.ts`) only re-export
   completed modules.

---

## 2. Package manifest conventions (`package.json`)

Here is an annotated template for a Vepr package manifest:

```json
{
  "name": "@vepr/my-service",
  "version": "1.0.0",
  "description": "My custom domain service for the Vepr framework",
  "repository": {
    "type": "git",
    "url": "https://github.com/vepr-lab/vepr.git",
    "directory": "packages/my-service"
  },
  "type": "module",
  "license": "MIT",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    },
    "./contracts": {
      "types": "./dist/contracts.d.ts",
      "default": "./dist/contracts.js"
    },
    "./package.json": "./package.json"
  },
  "files": ["dist"],
  "scripts": {
    "clean": "rimraf dist",
    "build": "rimraf dist && tsc",
    "dev": "tsc --watch",
    "test": "vitest run"
  },
  "dependencies": {
    "@vepr/core": "1.0.0"
  },
  "peerDependencies": {
    "@vepr/ui": "~0.0.0"
  },
  "peerDependenciesMeta": {
    "@vepr/ui": {
      "optional": true
    }
  },
  "devDependencies": {
    "@types/node": "^24",
    "rimraf": "^6.1.3",
    "typescript": "6.0.3",
    "vitest": "^5.0.0"
  }
}
```

### Critical rules for `dependencies`

- **Never use `workspace:*` in published packages:** The automated release
  workflow forbids `workspace:*` ranges before publishing to npm. Use the
  monorepo's current version (for example, `"1.0.0"`).
- **Align internal `@vepr/*` versions:** Ensure all internal `@vepr/*` dependencies
  match the exact workspace version (`1.0.0`) to avoid duplicate package
  resolution and lockfile corruption during `bun install`.

---

## 3. Implementing the `ServiceProvider`

Every capability in Vepr is mounted via a `ServiceProvider`. Create a dedicated
provider subclassing `ServiceProvider` from `@vepr/core`:

```ts
// src/providers/my-service.provider.ts
import { ServiceProvider } from "@vepr/core";
import { MY_SERVICE, type IMyService } from "../contracts.js";
import { MyServiceDriver } from "../drivers/my-service.driver.js";

export interface MyServiceOptions {
  apiKey?: string;
  timeoutMs?: number;
}

export class MyServiceProvider extends ServiceProvider {
  constructor(
    container: any,
    private readonly options: MyServiceOptions = {},
  ) {
    super(container);
  }

  override register(): void {
    // 1. Bind options value
    this.container.register({
      token: "MY_SERVICE_OPTIONS",
      useValue: this.options,
    });

    // 2. Register service as a singleton
    this.container.register({
      token: MY_SERVICE,
      useFactory: () => new MyServiceDriver(this.options),
      singleton: true,
    });
  }

  override async boot(): Promise<void> {
    // 3. Optional async initialization
    const service = await this.container.resolve<IMyService>(MY_SERVICE);
    await service.connect();
  }

  override async shutdown(): Promise<void> {
    // 4. Graceful cleanup on process termination
    const service = await this.container.resolve<IMyService>(MY_SERVICE);
    await service.disconnect();
  }
}
```

---

## 4. Registering console commands

If your package contributes CLI commands to the `vepr` console, implement a
subclass of `Command` from `@vepr/core/cli` and register it in the provider:

```ts
// src/commands/sync.command.ts
import { Command, type CommandInput, type Output } from "@vepr/core/cli";

export class SyncCommand extends Command {
  static override signature = "myservice:sync {--force : Force sync execution}";
  static override description = "Synchronize domain records with remote API";

  override async handle(input: CommandInput, output: Output): Promise<number> {
    output.info("Starting synchronization...");

    const force = input.hasOption("force");
    output.success(`Sync completed successfully (force: ${force}).`);

    return 0; // Exit code 0 indicates success
  }
}
```

In your `ServiceProvider`, implement the `commands()` method:

```ts
// src/providers/my-service.provider.ts
import { SyncCommand } from "../commands/sync.command.js";

export class MyServiceProvider extends ServiceProvider {
  // ...
  override commands() {
    return [SyncCommand];
  }
}
```

---

## 5. Exposing fluent builder methods (`composition.ts`)

To allow developers to configure your package fluently in `lib/vepr.ts`:

```ts
// src/composition.ts
import { ApplicationBuilder } from "@vepr/core";
import {
  MyServiceProvider,
  type MyServiceOptions,
} from "./providers/my-service.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    withMyService(options?: MyServiceOptions): this;
  }
}

ApplicationBuilder.prototype.withMyService = function (
  this: ApplicationBuilder,
  options?: MyServiceOptions,
): ApplicationBuilder {
  return this.use((c) => new MyServiceProvider(c, options));
};
```

Import `./composition.js` in your package's primary entry point (`src/index.ts`)
so the augmentation takes effect whenever the package is imported.

---

## 6. Checklist: creating a new package from scratch

Follow these steps when adding a new package to the monorepo:

1. **Scaffold directory:** Create `packages/<name>` with `src/providers/`, `tests/`, `package.json`, and `tsconfig.json`, plus the feature modules, `drivers/`, `adapters/`, or `migrations/` needed by the package.
2. **Define contracts and features:** Declare shared port interfaces and `Token<T>` symbols in `src/contracts.ts` (or inside each feature module), and keep types, services, repositories, and ORM models grouped by feature.
3. **Implement drivers and adapters:** Put backend/transport implementations of the package's port in `src/drivers/`, database migrations in `src/migrations/`, and any external framework bindings (React, Next.js, Hono) in `src/adapters/`.
4. **Re-export models if needed:** If the package exposes `./models`, collect feature models in `src/models/index.ts`.
5. **Create `ServiceProvider` and `composition.ts`:** Wire dependencies in `src/providers/` (`register()` and `boot()`) and augment `ApplicationBuilder` in `src/composition.ts`.
6. **Configure `package.json`:**
   - Set `"version": "1.0.0"` matching existing feature packages.
   - Configure subpath `"exports"` (for example, `.`, `./contracts`, `./models`, `./migrations`).
   - Use `"dependencies": { "@vepr/core": "1.0.0" }`.
7. **Write unit and integration tests:** Verify service logic and container
   resolution using in-memory doubles.
8. **Register package documentation and metadata:**
   - Add package documentation in `docs/developer-docs/packages/<name>/` and
     register the page in `meta.json`.
   - Add an API reference page in `docs/developer-docs/reference/packages/<name>.md`.
9. **Run verification checks:**
   - `bun run build:packages` (all packages compile and typecheck without errors)
   - `bun run check:write` (Biome formatting passes)
   - `bun run test` (all test suites pass)
   - `bun run check:docs` (documentation links and navigation valid)
