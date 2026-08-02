import type {
  FrmPermission,
  IFrmAuthorizationPort,
} from "@features/dynamicForms";

export const DEFAULT_MOCK_PERMISSIONS: readonly FrmPermission[] = [
  "ViewTemplates",
  "ManageTemplates",
  "PublishTemplates",
  "UseRuntimeForms",
];

/** In-memory authorization adapter used only by the local mock runtime. */
export default class MockFrmAuthorizationPort
  implements IFrmAuthorizationPort {
  private readonly permissions: Set<FrmPermission>;
  private readonly active: boolean;

  public constructor(
    permissions: readonly FrmPermission[] = DEFAULT_MOCK_PERMISSIONS,
    isActive: boolean = true,
  ) {
    this.permissions = new Set(permissions);
    this.active = isActive;
  }

  public can(permission: FrmPermission): boolean {
    return this.active && this.permissions.has(permission);
  }
}
