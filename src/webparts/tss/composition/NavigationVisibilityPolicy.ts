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
  readonly admIntakeEmailExclusions?: boolean;
}

const explicitlyDenied = (...decisions: readonly (boolean | undefined)[]): boolean =>
  decisions.length > 0 && decisions.every((decision) => decision === false);

const isGranted = (...decisions: readonly (boolean | undefined)[]): boolean =>
  decisions.some((decision) => decision === true);

/**
 * Maps RBAC permissions to hidden sidebar item IDs.
 * - Core operations (dashboard, tickets, intake, support catalog): visible by default,
 *   hidden only when explicitly denied (hideWhenDenied) to avoid initial flicker.
 * - Privileged / sensitive operations (ADM, SLA, Data Import, RMA): follow zero-trust
 *   (hideUnlessGranted), remaining hidden while loading until an explicit grant is confirmed.
 */
export const resolveHiddenSidebarItems = (
  permissions: INavigationPermissionSnapshot,
  initiallyHidden: readonly string[] = [],
): string[] => {
  const hidden = new Set(initiallyHidden);
  const hideWhenDenied = (itemId: string, ...decisions: readonly (boolean | undefined)[]): void => {
    if (explicitlyDenied(...decisions)) hidden.add(itemId);
  };
  const hideUnlessGranted = (itemId: string, ...decisions: readonly (boolean | undefined)[]): void => {
    if (!isGranted(...decisions)) hidden.add(itemId);
  };

  hideWhenDenied("dashboard", permissions.reportView);
  hideWhenDenied("intakeRequest", permissions.intakeRead);
  hideWhenDenied("tickets", permissions.ticketRead);
  hideUnlessGranted("rma", permissions.rmaRead);

  hideWhenDenied("supportCategories", permissions.mdmCustomerView);
  hideWhenDenied("assets", permissions.mdmDeviceView);
  hideWhenDenied("supportProjects", permissions.mdmProjectView);
  hideWhenDenied("ticketChannels", permissions.mdmTicketChannelView);
  hideUnlessGranted("projectDataImport", permissions.mdmImportExecute);

  hideUnlessGranted("slaPolicies", permissions.slaView);
  hideWhenDenied("frmTemplates", permissions.frmTemplateView);
  hideWhenDenied("frmEmailTemplates", permissions.frmTemplateView);

  hideUnlessGranted("admEmployees", permissions.admEmployeeRead, permissions.admEmployeeSync);
  hideUnlessGranted("admTeams", permissions.admTeamManage);
  hideUnlessGranted("admTaxonomy", permissions.admTeamManage);
  hideUnlessGranted("admRbac", permissions.admRoleManage, permissions.admPermissionView);
  hideUnlessGranted("admDataScope", permissions.admPermissionView);
  hideUnlessGranted("admRouting", permissions.admRoutingEvaluate);
  hideUnlessGranted("admIntakeEmailExclusions", permissions.admIntakeEmailExclusions);

  return Array.from(hidden);
};
