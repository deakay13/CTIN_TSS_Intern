import type { IPermissionPreviewEntityProvider } from '../domain/models';

export class PermissionPreviewEntityProviderRegistry {
  public constructor(private readonly providers: IPermissionPreviewEntityProvider[] = []) {}

  public getAll(): IPermissionPreviewEntityProvider[] {
    return [...this.providers];
  }
}
