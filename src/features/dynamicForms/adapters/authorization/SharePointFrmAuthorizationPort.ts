// Compatibility export for callers that referenced the former FRM adapter
// path. The concrete implementation is composed in supportRuntime so FRM
// itself keeps only the narrow IFrmAuthorizationPort contract.
export {
  default,
  FRM_PERMISSION_TO_ACTION_CODE,
} from "@features/supportRuntime/modules/FrmRbacAuthorizationPort";
export type {
  IFrmRbacAuthorizationDependencies,
} from "@features/supportRuntime/modules/FrmRbacAuthorizationPort";
