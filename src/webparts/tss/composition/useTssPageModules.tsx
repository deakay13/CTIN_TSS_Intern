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

  const frmAccessDenied = runtime.frm.status === "ready"
    && !!runtime.frm.services
    && runtime.frm.authorization?.can("ViewTemplates") !== true;

  return {
    routeElements: combineTssPageModules(modules, ROUTES),
    hiddenSidebarItems: frmAccessDenied
      ? ["frmTemplates", "frmEmailTemplates"]
      : [],
  };
};
