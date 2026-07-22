export interface ISupportCategory {
  id: number;
  code: string;
  name: string;
  isActive: boolean;
}

export interface ISupportCategoryRepository {
  existsByCode(code: string): Promise<boolean>;
}
