# @vepr/storage

File storage service, local filesystem driver, and S3-compatible driver for Vepr applications.

## Overview

`@vepr/storage` provides a multi-provider `StorageService` (`IStorageService`) and `IStorageProvider` port for uploading and deleting files across local disk and S3-compatible object storage.

### Key features

- **Multi-provider registry (`StorageService`)**: Register one or more `IStorageProvider` implementations, switch the default provider at runtime, or target a specific provider per call.
- **Built-in drivers**:
  - **Local filesystem (`LocalFileProvider`)**: Saves uploaded `File` objects to disk (defaulting to `public/uploads`), generates unique sanitized filenames, blocks dangerous or missing file extensions, and guards deletions against directory traversal.
  - **S3-compatible (`S3StorageProvider`)**: Uploads and deletes objects using AWS Signature Version 4 with `node:crypto` and native `fetch`-zero external AWS SDK dependencies. Compatible with Amazon S3, Cloudflare R2, MinIO, and DigitalOcean Spaces.
- **Automatic local fallback**: `StorageServiceProvider.boot()` registers `LocalFileProvider` as the default provider when no providers are registered.

## Installation

```bash
bun add @vepr/storage @vepr/core
```

There are no optional peer dependencies.

## Package exports

| Export subpath | Description |
| --- | --- |
| `@vepr/storage` | Main entry point exporting contracts, `StorageService`, `LocalFileProvider`, `S3StorageProvider`, and `StorageServiceProvider`. |
| `@vepr/storage/contracts` | `IStorageProvider`, `IStorageService`, `STORAGE_SERVICE`, `StorageData`, `StorageError`, and `StorageResult`. |
| `@vepr/storage/providers/local` | `LocalFileProvider` driver. |
| `@vepr/storage/providers/s3` | `S3StorageProvider` driver and `S3StorageConfig`. |
| `@vepr/storage/package.json` | Package manifest metadata. |

## Architecture and available drivers

| Driver | `id` | `name` | Backing store |
| --- | --- | --- | --- |
| `LocalFileProvider` | `"local"` | `"Local Filesystem"` | Local disk (`FILE_STORAGE_FOLDER` or `"public/uploads"`) |
| `S3StorageProvider` | `"s3"` | `"S3 Compatible Storage"` | Amazon S3, Cloudflare R2, MinIO, DigitalOcean Spaces |

### Security checks

Both built-in drivers reject uploads with dangerous extensions (such as `.html`, `.svg`, `.php`, `.js`, `.ts`, `.sh`, `.exe`, and others) by returning a `StorageError` object (`{ error: string }`). `LocalFileProvider` also:

- Rejects files with no extension.
- Strips path components and null bytes, and normalizes filenames to lowercase alphanumeric characters, underscores, and hyphens with a timestamp and random suffix.
- Verifies that resolved paths in `delete()` remain strictly inside `FILE_STORAGE_FOLDER` to prevent directory traversal.

## Configuration and ServiceProvider registration

### Registering `StorageServiceProvider`

```ts
import { Application } from "@vepr/core";
import { StorageServiceProvider } from "@vepr/storage";

const app = Application.configure().use(StorageServiceProvider).create();
await app.bootstrap();
```

During `register()`, `StorageServiceProvider` binds both `StorageService` and `STORAGE_SERVICE` (`Symbol.for("vepr:storage:service")`) as singletons. During `boot()`, if `storageService.getProviders().length === 0`, it instantiates `LocalFileProvider(config)`, registers it, and sets `"local"` as the default provider.

### Local storage configuration

`LocalFileProvider` reads `FILE_STORAGE_FOLDER` from `ConfigService` first, then `process.env.FILE_STORAGE_FOLDER`, and defaults to `"public/uploads"`.

When generating the public `url` returned in `StorageData`:

- A leading `"public"` segment is stripped from `FILE_STORAGE_FOLDER` (for example `"public/uploads"` produces URLs starting with `"/uploads/..."`).

### Registering `S3StorageProvider`

Register `S3StorageProvider` on the resolved `StorageService` (for example in a custom `ServiceProvider.boot()`):

```ts
import { ServiceProvider } from "@vepr/core";
import { STORAGE_SERVICE, type IStorageService } from "@vepr/storage";
import { S3StorageProvider } from "@vepr/storage/providers/s3";

export class S3Provider extends ServiceProvider {
  async boot(): Promise<void> {
    const storage = await this.container.resolve<IStorageService>(STORAGE_SERVICE);
    const s3 = new S3StorageProvider({
      bucket: process.env.S3_BUCKET!,
      region: process.env.S3_REGION!,
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
      endpoint: process.env.S3_ENDPOINT,
      publicUrl: process.env.S3_PUBLIC_URL,
      prefix: "uploads",
    });

    storage.registerProvider(s3);
    storage.setDefaultProvider("s3");
  }
}
```

## API reference

### Contracts (`@vepr/storage/contracts`)

#### `STORAGE_SERVICE`

`Token<IStorageService>` - `Symbol.for("vepr:storage:service")`

#### `StorageData`

```ts
export interface StorageData {
  name: string;
  url: string;
  type: string;
  size: number;
  service: string;
  serviceId: string;
}
```

#### `StorageError`

```ts
export interface StorageError {
  error: string;
}
```

#### `StorageResult`

```ts
export type StorageResult = StorageData | StorageError;
```

#### `IStorageProvider`

```ts
export interface IStorageProvider {
  id: string;
  name: string;
  upload(file: File, options?: any): Promise<StorageResult>;
  delete?(serviceId: string): Promise<boolean>;
}
```

#### `IStorageService`

```ts
export interface IStorageService {
  registerProvider(provider: IStorageProvider): void;
  unregisterProvider(id: string): void;
  setDefaultProvider(id: string): void;
  getDefaultProviderId(): string | null;
  upload(file: File, providerId?: string): Promise<StorageResult>;
  delete(keyOrUrl: string, providerId?: string): Promise<boolean>;
  getProviders(): Array<{ id: string; name: string }>;
}
```

### `StorageService`

`@Injectable()` class implementing `IStorageService`:

- `registerProvider(provider: IStorageProvider): void` - Registers a provider by `provider.id`. Sets it as the default if no default is set or if the current default is `"local"`.
- `unregisterProvider(id: string): void` - Removes a provider. If it was the default, falls back to `"local"` if registered, otherwise the first remaining provider or `null`.
- `setDefaultProvider(id: string): void` - Sets the default provider if `id` is registered.
- `getDefaultProviderId(): string | null`
- `upload(file: File, providerId?: string): Promise<StorageResult>` - Uses `providerId`, or the default provider, or falls back to `"local"`. Returns `{ error: "No storage provider available (local fallback failed)" }` if no matching provider exists.
- `delete(keyOrUrl: string, providerId?: string): Promise<boolean>` - Delegates to `provider.delete(keyOrUrl)`. Returns `false` if no provider is found or if the provider does not implement `delete`.
- `getProviders(): Array<{ id: string; name: string }>`

### `LocalFileProvider` (`@vepr/storage/providers/local`)

- `id = "local"`
- `name = "Local Filesystem"`
- `new LocalFileProvider(config: ConfigService)`
- `upload(file: File): Promise<StorageResult>` - Writes the file to `FILE_STORAGE_FOLDER` (creating the directory recursively if needed) and returns `StorageData` with `service: "local"` and `serviceId` set to the file path on disk, or `StorageError` on blocked extensions or write failure.
- `delete(keyOrUrl: string): Promise<boolean>` - Accepts either a disk path (`serviceId`) or a web URL starting with `"/"`. Returns `true` if the file existed and was unlinked, or `false` if missing, blocked by traversal checks, or an error occurred.

### `S3StorageProvider` (`@vepr/storage/providers/s3`)

```ts
export interface S3StorageConfig {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Optional custom S3-compatible endpoint (for example Cloudflare R2 or MinIO). */
  endpoint?: string;
  /** Optional public base URL for generated asset URLs. */
  publicUrl?: string;
  /** Optional key prefix (for example `"uploads"`). */
  prefix?: string;
  /** Custom fetch implementation (useful for testing). */
  fetchFn?: typeof fetch;
}
```

- `id = "s3"`
- `name = "S3 Compatible Storage"`
- `new S3StorageProvider(config: S3StorageConfig)`
- `upload(file: File): Promise<StorageResult>` - Signs a `PUT` request with AWS Signature Version 4. Uses `publicUrl` to build `url` when configured, otherwise uses the S3 endpoint URL. Sets `service: "s3"` and `serviceId` to the object key.
- `delete(serviceId: string): Promise<boolean>` - Signs a `DELETE` request for `serviceId`. Returns `true` when `response.ok` or `response.status === 404`.

## Practical usage examples

### Uploading and deleting a file

```ts
import { Application } from "@vepr/core";
import {
  STORAGE_SERVICE,
  StorageServiceProvider,
  type IStorageService,
} from "@vepr/storage";

const app = Application.configure().use(StorageServiceProvider).create();
await app.bootstrap();

const storage = await app.container.resolve<IStorageService>(STORAGE_SERVICE);

const file = new File(["hello world"], "greeting.txt", { type: "text/plain" });
const result = await storage.upload(file);

if ("error" in result) {
  console.error("Upload failed:", result.error);
} else {
  console.log("Uploaded URL:", result.url);
  await storage.delete(result.serviceId);
}
```

### Implementing a custom `IStorageProvider`

```ts
import type { IStorageProvider, StorageResult } from "@vepr/storage/contracts";

export class MemoryStorageProvider implements IStorageProvider {
  public id = "memory";
  public name = "In-Memory Storage";
  private files = new Map<string, Uint8Array>();

  async upload(file: File): Promise<StorageResult> {
    const key = `${Date.now()}-${file.name}`;
    this.files.set(key, new Uint8Array(await file.arrayBuffer()));
    return {
      name: file.name,
      url: `/memory/${key}`,
      type: file.type,
      size: file.size,
      service: this.id,
      serviceId: key,
    };
  }

  async delete(serviceId: string): Promise<boolean> {
    return this.files.delete(serviceId);
  }
}
```
