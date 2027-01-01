import {
  getActiveTransaction,
  isDatabaseInitialized,
  transaction,
} from "@vepr/orm";

export interface AuthTransactionResult<T> {
  value: T;
  /** True when this call started and committed the outermost transaction. */
  committed: boolean;
  /** True when the callback joined an already active transaction. */
  joinedOuter: boolean;
}

/**
 * Runs an auth write inside the active ORM transaction or starts a new one.
 * Outbox rows written inside the callback share the transaction, so a
 * rollback removes them together with the domain change.
 */
export async function withAuthTransaction<T>(
  callback: () => Promise<T>,
): Promise<AuthTransactionResult<T>> {
  if (!isDatabaseInitialized()) {
    return { value: await callback(), committed: true, joinedOuter: false };
  }
  if (getActiveTransaction()) {
    return {
      value: await callback(),
      committed: false,
      joinedOuter: true,
    };
  }
  const value = await transaction(callback);
  return { value, committed: true, joinedOuter: false };
}
