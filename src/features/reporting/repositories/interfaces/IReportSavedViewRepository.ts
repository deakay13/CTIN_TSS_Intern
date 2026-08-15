import type {
  IReportSavedView,
  IReportSavedViewAccess,
  IReportSavedViewDraft,
} from "../../domain/models/ReportSavedView";

export interface IReportSavedViewRepository {
  listVisible(
    access: IReportSavedViewAccess,
    signal?: AbortSignal,
  ): Promise<readonly IReportSavedView[]>;
  findOwnerName(
    ownerEmail: string,
    viewName: string,
    signal?: AbortSignal,
  ): Promise<IReportSavedView | undefined>;
  create(
    ownerEmail: string,
    draft: Omit<IReportSavedViewDraft, "query"> & { readonly filterJson: string },
    signal?: AbortSignal,
  ): Promise<IReportSavedView>;
  update(
    id: number,
    etag: string,
    ownerEmail: string,
    draft: Omit<IReportSavedViewDraft, "query"> & { readonly filterJson: string },
    signal?: AbortSignal,
  ): Promise<IReportSavedView>;
  delete(
    id: number,
    etag: string,
    ownerEmail: string,
    signal?: AbortSignal,
  ): Promise<void>;
}
