export const REPORT_PERMISSION_ACTION_CODES = {
  view: "report.view",
  kpiView: "report.kpi.view",
  drillDown: "report.drill_down",
  slaRiskView: "report.sla_risk.view",
  workloadView: "report.workload.view",
  customerProjectView: "report.customer_project.view",
  slaTimelineView: "report.sla_timeline.view",
  export: "report.export",
  savedViewManage: "report.saved_view.manage",
  savedViewShare: "report.saved_view.share",
} as const;

export type ReportPermissionActionCode = typeof REPORT_PERMISSION_ACTION_CODES[
  keyof typeof REPORT_PERMISSION_ACTION_CODES
];

export const REPORT_PERMISSION_ACTION_CODE_LIST: readonly ReportPermissionActionCode[] = Object.freeze(
  Object.keys(REPORT_PERMISSION_ACTION_CODES).map((key) =>
    REPORT_PERMISSION_ACTION_CODES[key as keyof typeof REPORT_PERMISSION_ACTION_CODES],
  ),
);
