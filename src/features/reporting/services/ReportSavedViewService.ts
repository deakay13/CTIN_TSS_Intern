import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type {
  IReportSavedView,
  IReportSavedViewAccess,
  IReportSavedViewDraft,
} from "../domain/models/ReportSavedView";
import ReportSavedViewPolicy from "../domain/policies/ReportSavedViewPolicy";
import type { IReportSavedViewRepository } from "../repositories/interfaces/IReportSavedViewRepository";
import ReportSavedViewSerializer from "./ReportSavedViewSerializer";

type SavedViewServiceErrorCode =
  | "FORBIDDEN"
  | "INVALID_SAVED_VIEW"
  | "SAVED_VIEW_NAME_EXISTS"
  | "SAVED_VIEW_READ_FAILED"
  | "SAVED_VIEW_WRITE_FAILED"
  | "SAVED_VIEW_CONFLICT"
  | "SAVED_VIEW_NOT_FOUND";

export type ReportSavedViewPermissionAssertion = (
  action: "report.saved_view.manage" | "report.saved_view.share",
) => void | Promise<void>;

export class ReportSavedViewService {
  private readonly policy = new ReportSavedViewPolicy();

  public constructor(
    private readonly repository: IReportSavedViewRepository,
    private readonly serializer: ReportSavedViewSerializer,
    private readonly assertAllowed?: ReportSavedViewPermissionAssertion,
    private readonly canManage?: () => boolean,
  ) {}

  public async list(
    access: IReportSavedViewAccess,
    signal?: AbortSignal,
  ): Promise<readonly IReportSavedView[]> {
    try {
      await this.assertAllowed?.("report.saved_view.manage");
      this.throwIfAborted(signal);
      const views = await this.repository.listVisible(access, signal);
      this.throwIfAborted(signal);
      return views;
    } catch (error) {
      this.rethrowSafe(error, "SAVED_VIEW_READ_FAILED");
    }
  }

  public async create(
    access: IReportSavedViewAccess,
    draft: IReportSavedViewDraft,
    signal?: AbortSignal,
  ): Promise<IReportSavedView> {
    try {
      await this.assertAllowed?.("report.saved_view.manage");
      if (draft.sharedScope) await this.assertAllowed?.("report.saved_view.share");
      // Authorization is deliberately first: an unapproved shared scope must never reach a repository call.
      this.policy.assertCanSave(draft, access);
      this.throwIfAborted(signal);
      const filterJson = this.serializer.serialize(draft.query);
      const existing = await this.repository.findOwnerName(access.principalEmail, draft.viewName, signal);
      this.throwIfAborted(signal);
      this.policy.assertNameAvailable(draft.viewName, existing);
      const created = await this.repository.create(access.principalEmail, { ...draft, filterJson }, signal);
      this.throwIfAborted(signal);
      return created;
    } catch (error) {
      this.rethrowSafe(error, "SAVED_VIEW_WRITE_FAILED");
    }
  }

  public async update(
    access: IReportSavedViewAccess,
    view: IReportSavedView,
    draft: IReportSavedViewDraft,
    signal?: AbortSignal,
  ): Promise<IReportSavedView> {
    try {
      await this.assertAllowed?.("report.saved_view.manage");
      if (draft.sharedScope) await this.assertAllowed?.("report.saved_view.share");
      // Both ownership and share authorization complete before duplicate lookup or mutation.
      this.policy.assertCanUpdate(view, access.principalEmail);
      this.policy.assertCanSave(draft, access);
      this.throwIfAborted(signal);
      const filterJson = this.serializer.serialize(draft.query);
      const existing = await this.repository.findOwnerName(access.principalEmail, draft.viewName, signal);
      this.throwIfAborted(signal);
      if (!existing || existing.id !== view.id) this.policy.assertNameAvailable(draft.viewName, existing);
      const updated = await this.repository.update(
        view.id,
        view.etag,
        access.principalEmail,
        { ...draft, filterJson },
        signal,
      );
      this.throwIfAborted(signal);
      return updated;
    } catch (error) {
      this.rethrowSafe(error, "SAVED_VIEW_WRITE_FAILED");
    }
  }

  public async delete(
    access: IReportSavedViewAccess,
    view: IReportSavedView,
    signal?: AbortSignal,
  ): Promise<void> {
    try {
      await this.assertAllowed?.("report.saved_view.manage");
      this.policy.assertCanDelete(view, access.principalEmail);
      this.throwIfAborted(signal);
      await this.repository.delete(view.id, view.etag, access.principalEmail, signal);
    } catch (error) {
      this.rethrowSafe(error, "SAVED_VIEW_WRITE_FAILED");
    }
  }

  public restore(view: IReportSavedView, options: IReportFilterOptionSnapshot): IReportQuery {
    try {
      if (this.canManage && !this.canManage()) throw new Error("FORBIDDEN");
      return this.serializer.restore(view.filterJson, options);
    } catch (error) {
      console.error("[TSS_SAVED_VIEW_SERVICE_RESTORE_ERROR]", JSON.stringify({
        viewId: view.id,
        viewName: view.viewName,
        filterJson: view.filterJson,
        error: error instanceof Error ? { message: error.message, stack: error.stack } : String(error),
      }, null, 2));
      this.rethrowSafe(error, "INVALID_SAVED_VIEW");
    }
  }

  private throwIfAborted(signal?: AbortSignal): void {
    if (signal?.aborted) {
      const error = new Error("Aborted");
      error.name = "AbortError";
      throw error;
    }
  }

  private rethrowSafe(error: unknown, fallback: SavedViewServiceErrorCode): never {
    if (error instanceof Error && error.name === "AbortError") throw error;
    if (error instanceof Error && this.isSafeErrorCode(error.message)) throw error;
    throw new Error(fallback);
  }

  private isSafeErrorCode(value: string): value is SavedViewServiceErrorCode {
    return value === "FORBIDDEN" || value === "INVALID_SAVED_VIEW" ||
      value === "SAVED_VIEW_NAME_EXISTS" || value === "SAVED_VIEW_READ_FAILED" ||
      value === "SAVED_VIEW_WRITE_FAILED" || value === "SAVED_VIEW_CONFLICT" ||
      value === "SAVED_VIEW_NOT_FOUND";
  }
}

export default ReportSavedViewService;
