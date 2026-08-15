import { createNotEvaluatedReportDataQuality } from "../../../../src/features/reporting/domain/models/ReportDataQuality";
import type {
  IReportExportDataset,
  IReportExportRequest,
} from "../../../../src/features/reporting/domain/models/ReportExport";
import type {
  IReportSavedView,
  IReportSavedViewAccess,
} from "../../../../src/features/reporting/domain/models/ReportSavedView";
import { ReportQueryService } from "../../../../src/features/reporting/services/ReportQueryService";

export const query = new ReportQueryService().createDefaultQuery(
  new Date("2026-08-01T10:00:00.000Z"),
);

export const access: IReportSavedViewAccess = {
  principalEmail: "owner@ctin.vn",
  canShare: false,
  visibleSharedScopes: [],
};

export const view: IReportSavedView = {
  id: 9,
  etag: '"2"',
  viewName: "Báo cáo tuần",
  ownerEmail: "owner@ctin.vn",
  reportType: "Dashboard",
  filterJson: JSON.stringify({
    schemaVersion: 1,
    dateRange: query.dateRange,
    filter: query.filter,
  }),
};

export const dataset: IReportExportDataset = {
  columns: [
    { key: "metric", label: "Chỉ số" },
    { key: "value", label: "Giá trị" },
  ],
  rows: [{ metric: "Open", value: 4 }],
  dataQuality: createNotEvaluatedReportDataQuality(),
};

export const request: IReportExportRequest = {
  reportType: "Dashboard",
  query,
  format: "xlsx",
};
