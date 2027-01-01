import {
  Container,
  EVENT_BUS,
  type IEventBus,
  type IJobQueue,
  JOB_QUEUE,
  MemoryJobQueue,
} from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { getKnex, initDatabase, isDatabaseInitialized } from "@vepr/orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { AuthService } from "../src/auth.service.js";
import type { AuthMaintenanceScheduler } from "../src/background/maintenance.scheduler.js";
import type { AuthMaintenanceService } from "../src/background/maintenance.service.js";
import {
  AUTH_JOBS,
  AUTH_MAINTENANCE_SCHEDULER,
  AUTH_MAINTENANCE_SERVICE,
  AUTH_NOTIFICATION_DISPATCHER,
  AUTH_NOTIFICATION_STORE,
  AUTH_OUTBOX_SERVICE,
  type AuthNotificationDispatcher,
  type AuthNotificationStore,
  AuthOutboxService,
  registerAuthJobHandlers,
  withAuthTransaction,
} from "../src/index.js";
import { AuthServiceProvider } from "../src/providers/auth.provider.js";
import { resolveAuthConfig } from "../src/strategies/config.js";
import { UserService } from "../src/users/user.service.js";

class CountingQueue extends MemoryJobQueue {
  public counts = new Map<string, number>();
  public override registerHandler(name: string, handler: any): void {
    this.counts.set(name, (this.counts.get(name) ?? 0) + 1);
    super.registerHandler(name, handler);
  }
}

describe("Auth JobQueue integration", () => {
  let db: any;
  let container: Container;
  let queue: IJobQueue;
  let authService: AuthService;
  let userService: UserService;
  let dispatcher: AuthNotificationDispatcher;
  let store: AuthNotificationStore;
  let outbox: AuthOutboxService;
  let maintenance: AuthMaintenanceService;
  let scheduler: AuthMaintenanceScheduler;
  const mailer = { sendMail: vi.fn() };

  beforeAll(async () => {
    db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });

    container = new Container();
    new KernelServiceProvider(container).register();

    const provider = new AuthServiceProvider(container, {
      background: {
        jobs: { notification: { maxRetries: 2, backoffMs: 0 } },
        maintenance: { intervalMs: 60_000 },
      },
    });
    provider.register();
    await provider.boot();

    container.register({
      token: Symbol.for("vepr:communication:mailer"),
      useValue: mailer,
    });

    queue = await container.resolve<IJobQueue>(JOB_QUEUE);
    authService = await container.resolve(AuthService);
    userService = await container.resolve(UserService);
    dispatcher = await container.resolve<AuthNotificationDispatcher>(
      AUTH_NOTIFICATION_DISPATCHER,
    );
    store = await container.resolve<AuthNotificationStore>(
      AUTH_NOTIFICATION_STORE,
    );
    outbox = await container.resolve<AuthOutboxService>(AUTH_OUTBOX_SERVICE);
    maintenance = await container.resolve<AuthMaintenanceService>(
      AUTH_MAINTENANCE_SERVICE,
    );
    scheduler = await container.resolve<AuthMaintenanceScheduler>(
      AUTH_MAINTENANCE_SCHEDULER,
    );

    // Runs the maintenance slot scheduled during boot and leaves the next
    // maintenance job delayed in the queue.
    await queue.drain();
  });

  beforeEach(() => {
    mailer.sendMail.mockReset();
    mailer.sendMail.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await queue.drain().catch(() => {});
    if (db) await db.destroy();
  });

  it("registers every auth job handler once per queue", () => {
    const counting = new CountingQueue();
    const config = resolveAuthConfig();
    registerAuthJobHandlers(counting, { container, config });
    registerAuthJobHandlers(counting, { container, config });

    expect(Array.from(counting.counts.keys()).sort()).toEqual(
      Object.values(AUTH_JOBS).sort(),
    );
    for (const count of counting.counts.values()) {
      expect(count).toBe(1);
    }
  });

  it("queues signup notifications without blocking the request and delivers them in a worker", async () => {
    const result = await authService.signUp({
      email: "jobs-signup@example.com",
      username: "jobsuser",
      password: "password123",
      terms: true,
    });
    expect(result.status).toBe("SUCCESS");
    if (result.status !== "SUCCESS") return;

    // No transport call during the auth request.
    expect(mailer.sendMail).not.toHaveBeenCalled();

    const jobs = await db("auth_outbox")
      .where("job_name", AUTH_JOBS.NOTIFICATION_SEND)
      .orderBy("created_at", "asc");
    expect(jobs.length).toBeGreaterThanOrEqual(2);
    for (const job of jobs) {
      const payload = JSON.parse(job.payload);
      expect(Object.keys(payload)).toEqual(["notificationId"]);
      expect(job.payload).not.toContain("password123");
    }

    const rows = await db("auth_notifications").select("payload_encrypted");
    for (const row of rows) {
      expect(String(row.payload_encrypted)).not.toContain("password123");
      expect(String(row.payload_encrypted)).not.toContain('"code"');
      expect(String(row.payload_encrypted)).not.toContain(
        "jobs-signup@example.com",
      );
    }

    await queue.drain();

    expect(mailer.sendMail).toHaveBeenCalled();
    const recipients = mailer.sendMail.mock.calls.map(
      (call: any[]) => call[0].to,
    );
    expect(
      recipients.every((to: string) => to === "jobs-signup@example.com"),
    ).toBe(true);
    const subjects = mailer.sendMail.mock.calls.map(
      (call: any[]) => call[0].subject,
    );
    expect(subjects).toContain("Welcome to your account");
    expect(subjects).toContain("Recovery Code");

    const latest = jobs[jobs.length - 1];
    const { notificationId } = JSON.parse(latest.payload);
    const record = await store.findById(notificationId);
    expect(record?.status).toBe("sent");

    // Re-running the same job is a no-op (idempotency).
    const callsBefore = mailer.sendMail.mock.calls.length;
    await queue.enqueue(AUTH_JOBS.NOTIFICATION_SEND, { notificationId });
    await queue.drain();
    expect(mailer.sendMail.mock.calls.length).toBe(callsBefore);
  });

  it("retries failed notification delivery and recovers pending work", async () => {
    const id = await dispatcher.enqueue("verification_email", {
      recipient: "retry@example.com",
      data: { code: "654321" },
    });
    expect(id).toBeTruthy();
    if (!id) throw new Error("Expected notification id");

    mailer.sendMail.mockRejectedValueOnce(new Error("SMTP down"));
    await queue.processNext();

    const afterFailure = await store.findById(id);
    expect(afterFailure?.status).toBe("pending");
    expect(afterFailure?.attempts).toBe(1);
    expect(afterFailure?.lastError).toContain("SMTP down");

    await queue.processNext();

    const afterRetry = await store.findById(id);
    expect(afterRetry?.status).toBe("sent");
    expect(afterRetry?.attempts).toBe(2);
    expect(mailer.sendMail).toHaveBeenCalledTimes(2);

    // Missed job payload is rejected without retry (non-retryable).
    const deadBefore = queue.getDeadLetters().length;
    await queue.enqueue(AUTH_JOBS.NOTIFICATION_SEND, {});
    await queue.processNext();
    expect(queue.getDeadLetters().length).toBe(deadBefore);
  });

  it("deduplicates notifications with the same dedupe key", async () => {
    const first = await dispatcher.enqueue("verification_email", {
      recipient: "dedupe@example.com",
      data: { code: "111111" },
      dedupeKey: "verify:dedupe@example.com:1",
    });
    const second = await dispatcher.enqueue("verification_email", {
      recipient: "dedupe@example.com",
      data: { code: "111111" },
      dedupeKey: "verify:dedupe@example.com:1",
    });
    expect(first).toBeTruthy();
    expect(second).toBeNull();

    await queue.drain();
    expect(mailer.sendMail).toHaveBeenCalledTimes(1);
  });

  it("rolls back outbox rows together with the domain transaction", async () => {
    await expect(
      withAuthTransaction(async () => {
        await outbox.record("auth.test.rollback", { value: 1 });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    const rows = await db("auth_outbox").where(
      "job_name",
      "auth.test.rollback",
    );
    expect(rows.length).toBe(0);
  });

  it("keeps outbox rows pending after dispatch failure and recovers them later", async () => {
    let failing = true;
    const fakeQueue = {
      enqueue: vi.fn(async () => {
        if (failing) throw new Error("queue unavailable");
        return "job-id";
      }),
    } as any;

    const config = resolveAuthConfig({
      background: { outbox: { retryDelayMs: 0, maxRetryDelayMs: 0 } },
    });
    const service = new AuthOutboxService(fakeQueue, config.background);
    await service.record("auth.test.recover", { value: 42 });

    const first = await service.flushPending();
    expect(first).toEqual({ dispatched: 0, failed: 1 });
    const pending = (await service.listPending()).filter(
      (entry) => entry.jobName === "auth.test.recover",
    );
    expect(pending).toHaveLength(1);
    expect(pending[0]?.attempts).toBe(1);
    expect(pending[0]?.lastError).toContain("queue unavailable");

    failing = false;
    const second = await service.flushPending();
    expect(second.dispatched).toBe(1);
    expect(second.failed).toBe(0);
    const remaining = (await service.listPending()).filter(
      (entry) => entry.jobName === "auth.test.recover",
    );
    expect(remaining).toHaveLength(0);
    expect(fakeQueue.enqueue).toHaveBeenCalledWith(
      "auth.test.recover",
      { value: 42 },
      expect.any(Object),
    );
  });

  it("notifies about security events through event subscriptions with spam limits", async () => {
    const signUp = await authService.signUp({
      email: "events@example.com",
      username: "eventsuser",
      password: "password123",
      terms: true,
    });
    expect(signUp.status).toBe("SUCCESS");
    if (signUp.status !== "SUCCESS") return;
    await queue.drain();
    mailer.sendMail.mockClear();

    // Two logins within the dedupe window produce one alert.
    await authService.signIn({
      email: "events@example.com",
      password: "password123",
    });
    await authService.signIn({
      email: "events@example.com",
      password: "password123",
    });
    await queue.drain();
    expect(mailer.sendMail).toHaveBeenCalledTimes(1);
    expect(mailer.sendMail.mock.calls[0]?.[0].subject).toBe(
      "New sign-in to your account",
    );

    mailer.sendMail.mockClear();
    await userService.updateUserPassword(signUp.user.id, "newpassword123");
    await queue.drain();
    expect(mailer.sendMail).toHaveBeenCalledTimes(1);
    expect(mailer.sendMail.mock.calls[0]?.[0].subject).toBe(
      "Your password was changed",
    );

    mailer.sendMail.mockClear();
    const bus = await container.resolve<IEventBus>(EVENT_BUS);
    await bus.publish("system:auth:suspicious-login", {
      email: "events@example.com",
      reason: "new-device",
    });
    await queue.drain();
    expect(mailer.sendMail).toHaveBeenCalledTimes(1);
    expect(mailer.sendMail.mock.calls[0]?.[0].subject).toBe(
      "Suspicious sign-in attempt",
    );
  });

  it("cleans up expired sessions, tokens and notifications and protects tasks with locks", async () => {
    const now = new Date().toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();
    const old = new Date(Date.now() - 30 * 24 * 60 * 60_000).toISOString();

    await db("users").insert({
      id: "maint-user",
      email: "maint@example.com",
      name: "Maint",
      recovery_code: "encrypted",
      created_at: now,
    });
    await db("sessions").insert({
      id: "expired-session",
      user_id: "maint-user",
      expires_at: past,
      created_at: now,
    });
    await db("verification_requests").insert({
      id: "expired-verification",
      email: "maint@example.com",
      code: "123",
      user_id: "maint-user",
      expires_at: past,
      created_at: now,
    });
    await db("reset_sessions").insert({
      id: "expired-reset",
      email: "maint@example.com",
      code: "123",
      user_id: "maint-user",
      expires_at: past,
      created_at: now,
    });
    await db("auth_oauth_states").insert({
      id: "expired-state",
      state_hash: "expired-state-hash",
      provider_id: "test",
      code_verifier: "verifier",
      redirect_uri: "http://localhost/callback",
      expires_at: past,
      created_at: now,
    });
    await db("auth_notifications").insert({
      id: "old-notification",
      kind: "verification_email",
      recipient: "maint@example.com",
      payload_encrypted: "x",
      status: "sent",
      created_at: old,
    });

    const sessions = await maintenance.cleanupSessions();
    expect(sessions.skipped).not.toBe(true);
    expect(sessions.deleted).toBeGreaterThanOrEqual(1);
    expect(
      await db("sessions").where("id", "expired-session").first(),
    ).toBeFalsy();

    const tokens = await maintenance.cleanupTokens();
    expect(tokens.verificationRequests).toBeGreaterThanOrEqual(1);
    expect(tokens.passwordResetSessions).toBeGreaterThanOrEqual(1);
    expect(tokens.oauthStates).toBeGreaterThanOrEqual(1);
    expect(tokens.notifications).toBeGreaterThanOrEqual(1);
    expect(
      await db("auth_oauth_states").where("id", "expired-state").first(),
    ).toBeFalsy();

    // An already held lock prevents an overlapping run.
    expect(await maintenance.acquireLock("sessions-cleanup", 10_000)).toBe(
      true,
    );
    const skipped = await maintenance.cleanupSessions();
    expect(skipped.skipped).toBe(true);
    await maintenance.releaseLock("sessions-cleanup");

    expect(await maintenance.acquireLock("maintenance", 10_000)).toBe(true);
    const run = await maintenance.runAll();
    expect(run.skipped).toBe(true);
    await maintenance.releaseLock("maintenance");
  });

  it("runs maintenance through job handlers and keeps a single schedule slot", async () => {
    const before = await db("auth_maintenance_state")
      .where("name", "maintenance")
      .first();
    expect(before).toBeTruthy();
    expect(Number(before.next_run_at)).toBeGreaterThan(Date.now());

    // Scheduling again before the slot is due is a no-op.
    expect(await scheduler.scheduleNextSlot()).toBe(false);
    expect(await scheduler.completeSlot(1)).toBe(false);

    const now = new Date().toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();
    await db("users").insert({
      id: "maint-job-user",
      email: "maintjob@example.com",
      name: "MaintJob",
      recovery_code: "encrypted",
      created_at: now,
    });
    await db("sessions").insert({
      id: "job-expired-session",
      user_id: "maint-job-user",
      expires_at: past,
      created_at: now,
    });

    await queue.enqueue(AUTH_JOBS.SESSIONS_CLEANUP, {});
    await queue.drain();
    expect(
      await db("sessions").where("id", "job-expired-session").first(),
    ).toBeFalsy();

    expect(isDatabaseInitialized()).toBe(true);
    expect(getKnex()).toBeTruthy();
  });
});
