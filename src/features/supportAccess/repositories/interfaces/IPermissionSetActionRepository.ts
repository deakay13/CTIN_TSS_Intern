export interface IPermissionSetActionMapping {
  id: number;
  permissionSetId: number;
  permissionSetCode: string;
  permissionActionId: number;
  actionCode: string;
}

export interface IPermissionSetActionRepository {
  getMappingsBySetId(permissionSetId: number): Promise<IPermissionSetActionMapping[]>;
  getMappingsBySetIds(permissionSetIds: number[]): Promise<Map<number, string[]>>;
  getMappingsByActionId(permissionActionId: number): Promise<IPermissionSetActionMapping[]>;
  syncMappingsForSet(permissionSetId: number, setCode: string, targetActionCodes: string[]): Promise<void>;
  deleteMappingsBySetId(permissionSetId: number): Promise<void>;
  deleteMappingsByActionId(permissionActionId: number): Promise<void>;
}
