import { ENV_TSS_REPORT_SAVED_VIEWS_LIST_TITLE } from "@config/EnvConfig";

export const REPORT_SAVED_VIEW_LIST = ENV_TSS_REPORT_SAVED_VIEWS_LIST_TITLE;

export const REPORT_SAVED_VIEW_FIELDS = {
  id: "Id",
  viewName: "ViewName",
  owner: "Owner",
  reportType: "ReportType",
  filterJson: "FilterJson",
  sharedScope: "SharedScope",
} as const;

export const REPORT_SAVED_VIEW_PAGE_SIZE = 200;
