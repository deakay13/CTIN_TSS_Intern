import * as React from "react";
import { useLocation } from "react-router-dom";

import {
  MDM_ROUTE_MODULE,
  type MdmRouteKey,
} from "@core/config/tssRoutes/modules/mdmRoutes";
import {
  MDM_PERMISSION_ACTION_CODES,
  type MdmPermissionActionCode,
} from "../constants";
import type { IMdmAccessSnapshot } from "../services/MdmAccessService";
import { useMdmAccess } from "../ui/MdmAccessContext";

export interface IMdmNavigationItem {
  readonly key: MdmRouteKey;
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  readonly isActive: boolean;
}

export interface IMdmDestinationAccessVM {
  readonly canViewCustomers: boolean;
  readonly canViewProjects: boolean;
  readonly canViewDevices: boolean;
  readonly canCreateProjects: boolean;
  readonly canCreateDevices: boolean;
}

const ACTION_BY_ROUTE: Readonly<Record<MdmRouteKey, MdmPermissionActionCode>> = {
  supportCategories: MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
  supportProjects: MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
  assets: MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
  ticketChannels: MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_VIEW,
  projectDataImport: MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE,
};

const LOCAL_LABEL_BY_ROUTE: Readonly<Record<MdmRouteKey, string>> = {
  supportCategories: "Khách hàng",
  supportProjects: "Dự án",
  assets: "Thiết bị",
  ticketChannels: "Kênh tiếp nhận",
  projectDataImport: "Nhập dữ liệu",
};

const normalizePath = (path: string): string =>
  path === "/" ? path : path.replace(/\/+$/, "");

export const buildMdmDestinationAccess = (
  access: IMdmAccessSnapshot,
): IMdmDestinationAccessVM => {
  const canViewCustomers = access.can(
    MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
  );
  const canViewProjects = access.can(
    MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
  );
  const canViewDevices = access.can(
    MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
  );

  return {
    canViewCustomers,
    canViewProjects,
    canViewDevices,
    canCreateProjects:
      canViewProjects &&
      access.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE),
    canCreateDevices:
      canViewDevices &&
      access.can(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE),
  };
};

export const buildMdmNavigationItems = (
  pathname: string,
  access: IMdmAccessSnapshot,
): readonly IMdmNavigationItem[] =>
  MDM_ROUTE_MODULE.routes
    .filter((route) => access.can(ACTION_BY_ROUTE[route.key]))
    .slice()
    .sort((left, right) => left.navigationOrder - right.navigationOrder)
    .map((route) => ({
      key: route.key,
      path: route.path,
      label: LOCAL_LABEL_BY_ROUTE[route.key],
      icon: route.icon,
      isActive: normalizePath(pathname) === normalizePath(route.path),
    }));

export const useMdmNavigationVM = (): readonly IMdmNavigationItem[] => {
  const location = useLocation();
  const { access } = useMdmAccess();

  return React.useMemo(
    () => buildMdmNavigationItems(location.pathname, access),
    [access, location.pathname],
  );
};

export const useMdmDestinationAccessVM = (): IMdmDestinationAccessVM => {
  const { access } = useMdmAccess();
  return React.useMemo(() => buildMdmDestinationAccess(access), [access]);
};
