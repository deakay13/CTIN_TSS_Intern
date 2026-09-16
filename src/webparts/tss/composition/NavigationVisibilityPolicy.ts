export interface INavigationPermissionSnapshot {
  readonly reportView?: boolean;
  readonly intakeRead?: boolean;
  readonly ticketRead?: boolean;
  readonly rmaRead?: boolean;
  readonly mdmCustomerView?: boolean;
  readonly mdmDeviceView?: boolean;
  readonly mdmProjectView?: boolean;
  readonly mdmImportExecute?: boolean;
  readonly mdmTicketChannelView?: boolean;
  readonly slaView?: boolean;
  readonly frmTemplateView?: boolean;
  readonly admEmployeeRead?: boolean;
  readonly admEmployeeSync?: boolean;
  readonly admTeamManage?: boolean;
  readonly admRoleManage?: boolean;
  readonly admPermissionView?: boolean;
  readonly admRoutingEvaluate?: boolean;
}

const explicitlyDenied = (...decisions: readonly (boolean | undefined)[]): boolean =>
  decisions.length > 0 && decisions.every((decision) => decision === false);

/**
 * Maps explicit RBAC denials to sidebar item ids. Undefined means the
 * permission is still loading or unavailable, so the menu remains visible.
 */
export const resolveHiddenSidebarItems = (
  permissions: INavigationPermissionSnapshot,
  initiallyHidden: readonly string[] = [],
): string[] => {
  const hidden = new Set(initiallyHidden);
  const hideWhenDenied = (itemId: string, ...decisions: readonly (boolean | undefined)[]): void => {
    if (explicitlyDenied(...decisions)) hidden.add(itemId);
  };

  hideWhenDenied("dashboard", permissions.reportView);
  hideWhenDenied("intakeRequest", permissions.intakeRead);
  hideWhenDenied("tickets", permissions.ticketRead);
  hideWhenDenied("rma", permissions.rmaRead);

  hideWhenDenied("supportCategories", permissions.mdmCustomerView);
  hideWhenDenied("assets", permissions.mdmDeviceView);
  hideWhenDenied("supportProjects", permissions.mdmProjectView);
  hideWhenDenied("ticketChannels", permissions.mdmTicketChannelView);
  hideWhenDenied("projectDataImport", permissions.mdmImportExecute);

  hideWhenDenied("slaPolicies", permissions.slaView);
  hideWhenDenied("frmTemplates", permissions.frmTemplateView);
  hideWhenDenied("frmEmailTemplates", permissions.frmTemplateView);

  hideWhenDenied("admEmployees", permissions.admEmployeeRead, permissions.admEmployeeSync);
  hideWhenDenied("admTeams", permissions.admTeamManage);
  hideWhenDenied("admTaxonomy", permissions.admTeamManage);
  hideWhenDenied("admRbac", permissions.admRoleManage, permissions.admPermissionView);
  hideWhenDenied("admDataScope", permissions.admPermissionView);
  hideWhenDenied("admRouting", permissions.admRoutingEvaluate);

  return Array.from(hidden);
};
