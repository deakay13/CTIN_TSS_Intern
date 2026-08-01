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

/** Test-only authorization port. It is enabled only by an explicit environment mode. */
export default class TemporaryFrmAuthorizationPort
  implements IFrmAuthorizationPort {
  public async load(_email: string): Promise<void> {
    // Deliberately no-op: the test environment has opted out of FRM RBAC.
  }

  public can(permission: FrmPermission): boolean {
    return ALL_FRM_PERMISSIONS.indexOf(permission) >= 0;
  }
}
