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

const combineDecisions = (...decisions: readonly (boolean | undefined)[]): boolean | undefined => {
  if (isGranted(...decisions)) return true;
  return explicitlyDenied(...decisions) ? false : undefined;
};

/**
 * Returns the first accessible landing path, null after every destination is
 * denied, or undefined while at least one permission is still unresolved.
 */
export const resolveAccessibleLandingPath = (
  permissions: INavigationPermissionSnapshot,
): string | null | undefined => {
  const destinations: readonly (readonly [boolean | undefined, string])[] = [
    [permissions.reportView, "/"],
    [permissions.intakeRead, "/intake"],
    [permissions.ticketRead, "/tickets"],
    [permissions.rmaRead, "/assets?section=rma"],
    [permissions.mdmCustomerView, "/support-categories"],
    [permissions.mdmDeviceView, "/assets"],
    [permissions.mdmProjectView, "/support-projects"],
    [permissions.slaView, "/sla-policies?section=definitions"],
    [permissions.mdmImportExecute, "/import-project-data"],
    [permissions.frmTemplateView, "/admin/form-templates"],
    [permissions.mdmTicketChannelView, "/ticket-channels"],
    [combineDecisions(permissions.admEmployeeRead, permissions.admEmployeeSync), "/adm?tab=employees"],
    [permissions.admTeamManage, "/adm?tab=teams"],
    [combineDecisions(permissions.admRoleManage, permissions.admPermissionView), "/adm?tab=rbac"],
    [permissions.admRoutingEvaluate, "/adm?tab=routing"],
    [permissions.admIntakeEmailExclusions, "/adm?tab=intake-email-exclusions"],
  ];
  const accessible = destinations.find(([decision]) => decision === true);
  if (accessible) return accessible[1];
  return destinations.every(([decision]) => decision === false) ? null : undefined;
};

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
  hideAllPermissionBoundItems = false,
): string[] => {
  const hidden = new Set(initiallyHidden);
  const hideWhenDenied = (itemId: string, ...decisions: readonly (boolean | undefined)[]): void => {
    if (hideAllPermissionBoundItems || explicitlyDenied(...decisions)) hidden.add(itemId);
  };
  const hideUnlessGranted = (itemId: string, ...decisions: readonly (boolean | undefined)[]): void => {
    if (hideAllPermissionBoundItems || !isGranted(...decisions)) hidden.add(itemId);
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
