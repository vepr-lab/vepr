import { isControlFlowError } from "../errors/control-flow.js";
import { Injectable } from "../ioc/decorators.js";
import type {
  EventHandler,
  IEventBus,
  PublishOptions,
  SystemEvent,
  SystemEventsMap,
} from "./contracts.js";

@Injectable()
export class EventBus implements IEventBus {
  private handlers: Map<string, Map<string, EventHandler>> = new Map();
  private _nextOnceId = 0;

  public subscribe<K extends keyof SystemEventsMap>(
    eventType: K | (string & {}),
    subscriberId: string,
    handler: EventHandler<SystemEventsMap[K]>,
  ): () => void {
    const type = eventType as string;
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Map());
    }
    const eventHandlers = this.handlers.get(type);

    if (eventHandlers?.has(subscriberId)) {
      return () => this.unsubscribe(type, subscriberId);
    }

    eventHandlers?.set(subscriberId, handler as EventHandler);

    return () => this.unsubscribe(type, subscriberId);
  }

  public unsubscribe(eventType: string, subscriberId: string): void {
    const eventHandlers = this.handlers.get(eventType);
    if (eventHandlers) {
      eventHandlers.delete(subscriberId);
    }
  }

  public once<K extends keyof SystemEventsMap>(
    eventType: K | (string & {}),
    handler: EventHandler<SystemEventsMap[K]>,
    subscriberIdPrefix = "once",
  ): () => void {
    const subscriberId = `${subscriberIdPrefix}:${Date.now()}:${++this._nextOnceId}`;
    let unsubscribed = false;

    const wrappedHandler: EventHandler<SystemEventsMap[K]> = async (event) => {
      if (!unsubscribed) {
        unsubscribed = true;
        this.unsubscribe(eventType as string, subscriberId);
      }
      return handler(event);
    };

    return this.subscribe(eventType, subscriberId, wrappedHandler);
  }

  public clearAll(): void {
    this.handlers.clear();
  }

  public async publish<K extends keyof SystemEventsMap>(
    eventType: K | (string & {}),
    payload: SystemEventsMap[K],
    source = "system",
    options?: PublishOptions,
  ): Promise<void> {
    const type = eventType as string;
    const eventHandlers = this.handlers.get(type);

    if (!eventHandlers) return;

    const handlers = Array.from(eventHandlers.values());

    const event: SystemEvent<SystemEventsMap[K]> = {
      type,
      payload,
      timestamp: Date.now(),
      source,
    };

    const errors: any[] = [];

    await Promise.all(
      handlers.map(async (handler) => {
        try {
          await handler(event);
        } catch (error: any) {
          if (isControlFlowError(error)) {
            throw error;
          }
          console.error(
            `[vepr:event] Handler Error for ${String(eventType)}:`,
            error,
          );
          if (options?.strict) {
            errors.push(error);
          }
        }
      }),
    );

    if (errors.length > 0) {
      if (errors.length === 1) {
        throw errors[0];
      }
      throw new AggregateError(
        errors,
        `Multiple handler errors (${errors.length}) occurred for event "${String(eventType)}"`,
      );
    }
  }

  public async publishStrict<K extends keyof SystemEventsMap>(
    eventType: K | (string & {}),
    payload: SystemEventsMap[K],
    source = "system",
  ): Promise<void> {
    return this.publish(eventType, payload, source, { strict: true });
  }
}

const globalForEventBus = globalThis as unknown as {
  __VEPR_EVENT_BUS__: EventBus | undefined;
};

export const eventBus = globalForEventBus.__VEPR_EVENT_BUS__ ?? new EventBus();

globalForEventBus.__VEPR_EVENT_BUS__ = eventBus;
