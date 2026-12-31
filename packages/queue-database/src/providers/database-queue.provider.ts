import {
  AppError,
  type Container,
  JOB_QUEUE,
  ServiceProvider,
  type Token,
} from "@vepr/core";
import { type CommandEntry, createQueueCommands } from "@vepr/core/cli";
import {
  DatabaseJobQueue,
  type DatabaseJobQueueOptions,
  type IDatabaseQueueClient,
} from "../database-queue.js";

/** Shared container token used by `@vepr/orm` for the primary Knex instance. */
const DATABASE_TOKEN: Token<IDatabaseQueueClient> = Symbol.for(
  "vepr:kernel:database",
);

export type DatabaseQueueServiceOptions = DatabaseJobQueueOptions & {
  client?: IDatabaseQueueClient;
};

export class DatabaseQueueServiceProvider extends ServiceProvider {
  private dbQueue: DatabaseJobQueue | null = null;
  private autoCreateDbTables = true;

  constructor(
    container: Container,
    private readonly options: DatabaseQueueServiceOptions = {},
  ) {
    super(container);
  }

  override commands(): CommandEntry[] {
    return createQueueCommands();
  }

  override register(): void {
    this.autoCreateDbTables = this.options.autoCreateTables ?? true;

    const clientSource =
      this.options.client ??
      (async () => {
        if (this.container.has(DATABASE_TOKEN)) {
          return await this.container.resolve(DATABASE_TOKEN);
        }
        if (this.container.has("Knex")) {
          return await this.container.resolve<IDatabaseQueueClient>("Knex");
        }
        throw AppError.Internal(
          "[Queue] DatabaseJobQueue requires @vepr/orm (DatabaseServiceProvider) or an explicit `client`.",
        );
      });

    const queue = new DatabaseJobQueue(clientSource, this.options);
    this.dbQueue = queue;

    this.container.register({
      token: JOB_QUEUE,
      useValue: queue,
      singleton: true,
    });
  }

  override async boot(): Promise<void> {
    if (
      this.dbQueue &&
      this.autoCreateDbTables &&
      process.env.VEPR_CLI !== "1"
    ) {
      if (
        this.options.client ||
        this.container.has(DATABASE_TOKEN) ||
        this.container.has("Knex")
      ) {
        await this.dbQueue.ensureSchema();
      }
    }
  }
}
