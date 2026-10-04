import * as React from "react";
import { Navigate, useLocation } from "react-router-dom";

import { INTAKE_PERMISSION_ACTION_CODES } from "@features/intakeRequest/constants";
import { useIntakeAccess } from "@features/intakeRequest/components/IntakeAccessContext";
import { Layout, type LayoutProps } from "@features/layout";
import { PageState } from "@core/ui/page/PageState";
import { MDM_PERMISSION_ACTION_CODES } from "@features/supportCatalog/constants";
import { useMdmAccess } from "@features/supportCatalog/ui/MdmAccessContext";
import {
  PERMISSION_ACTION_CODES,
} from "@features/supportAccess/constants";
import { useAdmAccess } from "@features/supportAccess/ui";
import { RMA_PERMISSION_ACTION_CODES, useRmaAccess } from "@features/rma";

import { useNavigationAccess } from "./NavigationAccessContext";
import {
  resolveAccessibleLandingPath,
  resolveHiddenSidebarItems,
  type INavigationPermissionSnapshot,
} from "./NavigationVisibilityPolicy";

export interface IPermissionAwareLayoutProps extends LayoutProps {
  readonly runtimePermissions: Pick<
    INavigationPermissionSnapshot,
    "ticketRead" | "frmTemplateView"
  >;
  readonly runtimePermissionsLoading: boolean;
}

export const PermissionAwareLayout: React.FC<IPermissionAwareLayoutProps> = (props) => {
  const { runtimePermissions, ...layoutProps } = props;
  const location = useLocation();
  const navigation = useNavigationAccess();
  const rma = useRmaAccess();
  const mdm = useMdmAccess();
  const intake = useIntakeAccess();
  const adm = useAdmAccess();

  const navigationReady = !navigation.isLoading && !navigation.error && navigation.access;
  const rmaReady = !rma.isLoading && !rma.error && rma.access;
  const mdmReady = !mdm.isLoading && !mdm.error;
  const intakeReady = !intake.isLoading && !intake.error;
  const admReady = !adm.isLoading && !adm.error;
  const permissionsLoading = props.runtimePermissionsLoading
    || navigation.isLoading
    || rma.isLoading
    || mdm.isLoading
    || intake.isLoading
    || adm.isLoading;

  const permissions: INavigationPermissionSnapshot = {
    ...runtimePermissions,
    reportView: navigationReady ? navigation.access?.reportView : undefined,
    slaView: navigationReady ? navigation.access?.slaView : undefined,
    rmaRead: rmaReady ? rma.access?.can(RMA_PERMISSION_ACTION_CODES.read) : undefined,
    mdmCustomerView: mdmReady ? mdm.access.can(MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW) : undefined,
    mdmDeviceView: mdmReady ? mdm.access.can(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW) : undefined,
    mdmProjectView: mdmReady ? mdm.access.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW) : undefined,
    mdmTicketChannelView: mdmReady ? mdm.access.can(MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_VIEW) : undefined,
    mdmImportExecute: mdmReady ? mdm.access.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE) : undefined,
    intakeRead: intakeReady ? intake.access.can(INTAKE_PERMISSION_ACTION_CODES.INTAKE_READ) : undefined,
    admEmployeeRead: admReady ? adm.access.can(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_READ) : undefined,
    admEmployeeSync: admReady ? adm.access.can(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC) : undefined,
    admTeamManage: admReady ? adm.access.can(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE) : undefined,
    admRoleManage: admReady ? adm.access.can(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES) : undefined,
    admPermissionView: admReady ? adm.access.can(PERMISSION_ACTION_CODES.ADM_PERMISSION_VIEW) : undefined,
    admRoutingEvaluate: admReady ? adm.access.can(PERMISSION_ACTION_CODES.ADM_ROUTING_EVALUATE) : undefined,
    admIntakeEmailExclusions: admReady ? adm.access.can(PERMISSION_ACTION_CODES.ADM_INTAKE_EMAIL_EXCLUSION_MANAGE) : undefined,
  };
  const hiddenSidebarItems = resolveHiddenSidebarItems(
    permissions,
    props.hiddenSidebarItems,
    permissionsLoading,
  );
  const landingPath = resolveAccessibleLandingPath(permissions);

  const isRmaRoute = props.route.key === "assets"
    && new URLSearchParams(location.search).get("section") === "rma";
  const route = isRmaRoute
    ? { ...props.route, label: "RMA", icon: "Repair", description: "Theo dõi bảo hành, sửa chữa và thay thế thiết bị." }
    : props.route;

  if (route.key === "dashboard" && permissions.reportView === false && landingPath) {
    return <Navigate to={landingPath} replace />;
  }

  const children = route.key === "dashboard" && landingPath === null
    ? <PageState kind="empty" message="Bạn chưa được cấp quyền sử dụng hệ thống TSS. Vui lòng liên hệ quản trị viên để được cấp quyền." />
    : props.children;

  return <Layout {...layoutProps} route={route} hiddenSidebarItems={hiddenSidebarItems}>{children}</Layout>;
};
