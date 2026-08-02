import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { TSS_ROUTES } from "@core/config/tssRoutes";
import type { ICurrentUser } from "@core/models";
import { useTssRuntime } from "@features/supportRuntime";
import { combineTssPageModules } from "./combineTssPageModules";
import { useAdmPageModule } from "./modules/admModule";
import { useFrmPageModule } from "./modules/frmModule";
import { useMdmPageModule } from "./modules/mdmModule";
import { usePlatformPageModule } from "./modules/platformModule";
import { useSlaPageModule } from "./modules/slaModule";

/**
 * Stable composition registry. Feature branches must only edit their owned
 * module file; the hook order below must remain unchanged.
 */
export const useTssPageModules = (
  context: WebPartContext,
  currentUser: ICurrentUser,
) => {
  const runtime = useTssRuntime(currentUser);
  const modules = [
    usePlatformPageModule(currentUser, runtime),
    useAdmPageModule(runtime, context),
    useMdmPageModule(runtime, context),
    useSlaPageModule(runtime),
    useFrmPageModule(runtime),
  ];

  return combineTssPageModules(modules, TSS_ROUTES);
};
