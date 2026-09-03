import { PermissionAction } from "../models";

export type PermissionActionCategory = PermissionAction["category"];

export function inferCategoryFromActionCode(actionCode: string): PermissionActionCategory {
  const normalizedCode = (actionCode || "").toLowerCase();

  if (normalizedCode.startsWith("tkt.") || normalizedCode.startsWith("ticket.")) return "TKT";
  if (normalizedCode.startsWith("intake.")) return "INT";
  if (normalizedCode.startsWith("adm.")) return "ADM";
  if (normalizedCode.startsWith("mdm.")) return "MDM";
  if (normalizedCode.startsWith("sla.")) return "SLA";
  if (normalizedCode.startsWith("frm.")) return "FRM";
  if (normalizedCode.startsWith("rep.") || normalizedCode.startsWith("report.")) return "REP";
  if (normalizedCode.startsWith("rma.")) return "RMA";
  return "ADM";
}
