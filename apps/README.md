# Vepr applications

The `apps/` directory contains deployable applications, reference implementations,
and web portals for the Vepr ecosystem.

These applications demonstrate how the modular components of Vepr-such as the
IoC container, Active Record ORM, authentication, RBAC, queues, and UI
components-assemble within Next.js App Router environments.

## Architectural role

Applications in this directory represent complete, deployable software systems:

- **Integration targets and benchmarks:** Applications serve as automated and
  manual integration environments, ensuring that changes to framework packages
  function reliably in realistic runtime conditions.
- **Reference architectures:** Each application provides concrete patterns for
  structuring the composition root (`lib/vepr.ts`), executing database migrations,
  validating Server Actions, and mounting dynamic UI widgets.
- **Production web portals:** Applications provide public interfaces,
  documentation sites, and administrative shells built on top of the framework.

<!-- prettier-ignore -->
> [!NOTE]
> Applications may depend on core packages (`packages/*`), but framework
> packages must never import code from `apps/`.

## Application anatomy

Applications built on Vepr follow standard Next.js conventions while integrating
the framework lifecycle:

```
apps/<name>/
├── app/                # Next.js App Router layouts, pages, and route handlers
├── lib/
│   └── vepr.ts         # Central composition root and service provider wiring
├── public/             # Static web assets
├── package.json        # Workspace manifest and dependencies
├── next.config.ts      # Next.js configuration
└── tsconfig.json       # TypeScript configuration
```

### The composition root

Every application defines an entry point (conventionally `lib/vepr.ts`) that
configures the `Application` builder and exports `app` and `bootstrap`:

```ts
import "@vepr/auth";
import { Application } from "@vepr/core";
import { NextTransportServiceProvider } from "@vepr/core/next";
import { DatabaseServiceProvider } from "@vepr/orm";

export const app = Application.configure()
  .use(NextTransportServiceProvider)
  .use(DatabaseServiceProvider)
  .withAuth({
    routes: {
      signIn: "/login",
      signUp: "/register",
      afterLogin: "/panel",
      afterLogout: "/login",
    },
  })
  .create();

let bootstrapPromise: Promise<void> | null = null;

export async function bootstrap(): Promise<void> {
  if (app.isBootstrapped()) {
    return;
  }
  if (!bootstrapPromise) {
    bootstrapPromise = app.bootstrap().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}
```

## Development commands

You can run, build, and test applications using Bun workspace filters from the
monorepo root (using each app's `package.json` `name`).

To start an application in development mode:

```bash
bun --filter '<app-name>' dev
```

To create an optimized production build:

```bash
bun --filter '<app-name>' build
```

To run an application in production mode or execute its tests:

```bash
bun --filter '<app-name>' start
bun --filter '<app-name>' test
```

Inside an application directory, you can also run the Vepr console CLI:

```bash
bun vepr list
```

## Working with AI coding agents

When building or maintaining Vepr applications with AI coding assistants,
install the official Vepr Agent Skill so your assistant has accurate guidance on
`@vepr/*` APIs, `lib/vepr.ts` composition, ORM patterns, authentication, and
CLI commands:

```bash
npx skills add vepr-lab/vepr
```

See [Vepr Agent Skill](../skills/README.md) for manual installation options.

## Related documentation

For more details on monorepo architecture and runtime boundaries:

- [Architecture & Ecosystem Design](../docs/maintainer-notes/architecture.md)
- [Public Developer Documentation](https://vepr.eu/docs)
