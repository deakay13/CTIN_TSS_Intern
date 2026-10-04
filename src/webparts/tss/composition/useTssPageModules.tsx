import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { useTssRuntime } from "@features/supportRuntime";
import { combineTssPageModules } from "./combineTssPageModules";
import { useAdmPageModule } from "./modules/admModule";
import { useFrmPageModule } from "./modules/frmModule";
import { useMdmPageModule } from "./modules/mdmModule";
import { usePlatformPageModule } from "./modules/platformModule";
import { useSlaPageModule } from "./modules/slaModule";
import { useTktPageModule } from "./modules/tktModule";
import { ROUTES } from "../routing/routes";
import type { IRmaRuntime } from "@features/rma";
import { TICKET_PERMISSION_ACTION_CODES } from "@features/tickets";
import type { INavigationPermissionSnapshot } from "./NavigationVisibilityPolicy";

/**
 * Stable composition registry. Feature branches must only edit their owned
 * module file; the hook order below must remain unchanged.
 */
export const useTssPageModules = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  rmaRuntime: IRmaRuntime,
) => {
  const runtime = useTssRuntime(context, currentUser);
  const modules = [
    usePlatformPageModule(context, currentUser, runtime),
    useTktPageModule(context, currentUser, runtime, rmaRuntime),
    useAdmPageModule(runtime, context),
    useMdmPageModule(runtime, context, rmaRuntime),
    useSlaPageModule(runtime, context, currentUser),
    useFrmPageModule(runtime, context),
  ];

  const frmTemplateView = runtime.frm.status === "ready" && !!runtime.frm.services
    ? runtime.frm.authorization?.can("ViewTemplates")
    : undefined;
  const platform = runtime.platform as typeof runtime.platform & {
    readonly ticketAccessLoading?: boolean;
    readonly ticketAccessError?: string;
  };
  const ticketRead = !platform.ticketAccessLoading
    && !platform.ticketAccessError
    && platform.ticketUiRuntime.access
    ? platform.ticketUiRuntime.access.canAction(TICKET_PERMISSION_ACTION_CODES.read)
    : undefined;
  const runtimePermissions: Pick<
    INavigationPermissionSnapshot,
    "ticketRead" | "frmTemplateView"
  > = { ticketRead, frmTemplateView };
  const runtimePermissionsLoading = Boolean(platform.ticketAccessLoading)
    || runtime.frm.status === "loading";

  return {
    routeElements: combineTssPageModules(modules, ROUTES),
    runtimePermissions,
    runtimePermissionsLoading,
  };
};
