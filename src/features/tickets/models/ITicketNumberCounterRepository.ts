/**
 * Atomically increments a named counter and returns the new value.
 * Implementations must guarantee that two concurrent callers for the same
 * `counterKey` never receive the same value (e.g. via optimistic-concurrency
 * retry), so the returned value alone is safe to use as a unique sequence.
 */
export interface ITicketNumberCounterRepository {
  incrementAndGet(counterKey: string): Promise<number>;
  /**
   * Raises the counter's stored value to at least `minimum` (a no-op if it is
   * already there or ahead). Optional: used as a one-time correction when the
   * counter has fallen behind reality — e.g. it kept incrementing during
   * earlier failed attempts, or legacy Tickets exist that predate the
   * counter — so the next incrementAndGet clears that backlog in one step
   * instead of retrying one number at a time.
   */
  advanceTo?(counterKey: string, minimum: number): Promise<void>;
}
