import type {
  FrmPermission,
  IFrmAuthorizationPort,
} from "../../contracts/IFrmAuthorizationPort";

const ALL_FRM_PERMISSIONS: readonly FrmPermission[] = [
  "ViewTemplates",
  "ManageTemplates",
  "PublishTemplates",
  "UseRuntimeForms",
];

/** Test-environment adapter enabled only by an explicit runtime configuration. */
export default class TemporaryFrmAuthorizationPort
  implements IFrmAuthorizationPort {
  public async load(_email: string): Promise<void> {
    // Deliberately no-op: the test environment has opted out of FRM RBAC.
  }

  public can(permission: FrmPermission): boolean {
    return ALL_FRM_PERMISSIONS.indexOf(permission) >= 0;
  }
}
