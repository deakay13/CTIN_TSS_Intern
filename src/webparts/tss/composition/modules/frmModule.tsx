import type { FrmRouteKey } from "@core/config/tssRoutes/modules/frmRoutes";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";

/**
 * Owner: feature/frm-dynamic-form.
 * AI scope: replace the empty page map when FRM has a real page; do not add
 * placeholders and do not edit the root registry.
 */
export const useFrmPageModule = (
  _runtime: TssRuntime,
): ITssPageModule<FrmRouteKey> => ({
  key: "frm",
  pages: {},
});
