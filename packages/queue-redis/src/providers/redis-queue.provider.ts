import { type Container, JOB_QUEUE, ServiceProvider } from "@vepr/core";
import { type CommandEntry, createQueueCommands } from "@vepr/core/cli";
import {
  type IRedisQueueClient,
  RedisJobQueue,
  type RedisJobQueueOptions,
} from "../redis-queue.js";

export interface RedisQueueServiceOptions extends RedisJobQueueOptions {
  client: IRedisQueueClient;
}

export class RedisQueueServiceProvider extends ServiceProvider {
  constructor(
    container: Container,
    private readonly options: RedisQueueServiceOptions,
  ) {
    super(container);
  }

  override commands(): CommandEntry[] {
    return createQueueCommands();
  }

  override register(): void {
    const { client, prefix } = this.options;
    this.container.register({
      token: JOB_QUEUE,
      useValue: new RedisJobQueue(client, { prefix }),
      singleton: true,
    });
  }
}
