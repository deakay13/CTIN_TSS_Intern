export interface ISupportCategory {
  id: number;
  code: string;
  name: string;
  region?: string;
  serviceGroup?: string;
  isActive: boolean;
}

export interface ISupportCategoryRepository {
  existsByCode(code: string): Promise<boolean>;
}
