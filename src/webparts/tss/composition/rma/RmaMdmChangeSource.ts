import { rmaDiagnosticWarn } from "@features/rma/services/rmaDiagnostics";

/** Scoped to one runtime; composition subscribes the MDM catalog, never RMA UI. */
export class RmaMdmChangeSource {
  private readonly listeners = new Set<(projectId?: number) => void>();

  public readonly subscribe = (listener: (projectId?: number) => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  public readonly notify = (projectId?: number): void => {
    this.listeners.forEach((listener) => {
      try { listener(projectId); }
      catch (error) { rmaDiagnosticWarn("RMA_MDM_CACHE_INVALIDATION_FAILED", { projectId }, error); }
    });
  };
}
