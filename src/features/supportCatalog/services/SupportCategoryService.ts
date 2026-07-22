import type { ISupportCategory, ISupportCategoryRepository } from "../models/ISupportCategory";

export interface ICreateSupportCategoryInput {
  code: string;
  name: string;
}

export default class SupportCategoryService {
  public constructor(private readonly repository: ISupportCategoryRepository) {}

  public async prepareCreate(
    input: ICreateSupportCategoryInput,
  ): Promise<Omit<ISupportCategory, "id">> {
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    if (!code || !name) throw new Error("Support category code and name are required.");
    if (await this.repository.existsByCode(code)) {
      throw new Error(`Support category '${code}' already exists.`);
    }
    return { code, name, isActive: true };
  }
}
