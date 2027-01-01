import type { MfaDriver, MfaDriverContext } from "../entities.js";

export class MfaDriverRegistry {
  private drivers = new Map<string, MfaDriver>();
  private initialized = new Set<string>();

  register(driver: MfaDriver): void {
    if (this.drivers.has(driver.id)) {
      throw new Error(`MFA driver already registered: ${driver.id}`);
    }
    this.drivers.set(driver.id, driver);
  }

  unregister(id: string): void {
    this.drivers.delete(id);
    this.initialized.delete(id);
  }

  get(id: string): MfaDriver | undefined {
    return this.drivers.get(id);
  }

  has(id: string): boolean {
    return this.drivers.has(id);
  }

  list(): MfaDriver[] {
    return [...this.drivers.values()];
  }

  async initializeAll(context: MfaDriverContext): Promise<void> {
    for (const driver of this.drivers.values()) {
      if (!this.initialized.has(driver.id)) {
        await driver.initialize(context);
        this.initialized.add(driver.id);
      }
    }
  }

  async disposeAll(): Promise<void> {
    for (const driver of this.drivers.values()) {
      if (driver.dispose) await driver.dispose();
    }
    this.initialized.clear();
  }
}

export const mfaDriverRegistry = new MfaDriverRegistry();
