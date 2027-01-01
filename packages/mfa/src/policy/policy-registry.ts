import type { MfaPolicyProvider } from "../entities.js";

export class MfaPolicyRegistry {
  private providers: MfaPolicyProvider[] = [];

  register(provider: MfaPolicyProvider): void {
    if (this.providers.some((p) => p.id === provider.id)) {
      throw new Error(`MFA policy provider already registered: ${provider.id}`);
    }
    this.providers.push(provider);
  }

  unregister(id: string): void {
    this.providers = this.providers.filter((p) => p.id !== id);
  }

  list(): MfaPolicyProvider[] {
    return [...this.providers];
  }
}

export const mfaPolicyRegistry = new MfaPolicyRegistry();
