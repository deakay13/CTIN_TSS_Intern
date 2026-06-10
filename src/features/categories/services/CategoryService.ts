import type CategoryRepository from "../repositories/CategoryRepository";
import type { ICategoryInput } from "../repositories/CategoryRepository";
import type { ICategory } from "../models/ICategory";
import type DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import { createLogger } from "@core/helper";

import type { ProjectRepository } from "@features/projects";
import type { WorklogRepository } from "@features/reports";
import type { PlanRepository } from "@features/plans";

const logger = createLogger("CategoryService");

export default class CategoryService {
  constructor(
    private readonly repo: CategoryRepository,
    private readonly deptRepo: DepartmentRepository,
    private readonly projectRepo: ProjectRepository,
    private readonly worklogRepo: WorklogRepository,
    private readonly planRepo: PlanRepository,
  ) {}

  /**
   * Lấy SRM role của user cho module CAT.
   * Manager -> CRUD toàn bộ
   * UnitManager -> View + Search only
   * Employee -> không có quyền vào CAT
   */
  public async getUserRole(email: string): Promise<SRMRole> {
    if (!email) return SRMRole.Employee;
    try {
      return await this.deptRepo.getUserSRMRole(email);
    } catch (err) {
      logger.error("getUserRole error:", err);
      return SRMRole.Employee;
    }
  }

  /** Shorthand: user có quyền Manager không */
  public async isManager(email: string): Promise<boolean> {
    return (await this.getUserRole(email)) === SRMRole.Manager;
  }

  /** Shorthand: user có quyền tối thiểu để xem CAT (Manager hoặc UnitManager) */
  public async canView(email: string): Promise<boolean> {
    const role = await this.getUserRole(email);
    return role === SRMRole.Manager || role === SRMRole.UnitManager;
  }

  public async getAll(): Promise<ICategory[]> {
    return this.repo.getAll();
  }

  public async getById(id: number): Promise<ICategory | undefined> {
    return this.repo.getById(id);
  }

  /**
   * Validate và tạo mới. Trả về ICategory đã tạo hoặc throw Error.
   */
  public async create(payload: ICategoryInput): Promise<ICategory> {
    this.validatePayload(payload);
    await this.assertUnique(payload.title, payload.group, undefined);
    return this.repo.create(payload);
  }

  /**
   * Validate và cập nhật. Group là thuộc tính cố định sau khi tạo,
   * nên luôn giữ lại group hiện tại của danh mục.
   */
  public async update(id: number, payload: ICategoryInput): Promise<ICategory> {
    const existing = await this.repo.getById(id);
    if (!existing) throw new Error(`Không tìm thấy danh mục #${id} để cập nhật.`);

    const nextPayload: ICategoryInput = {
      ...payload,
      group: existing.group,
    };

    this.validatePayload(nextPayload);
    await this.assertUnique(nextPayload.title, nextPayload.group, id);
    return this.repo.update(id, nextPayload);
  }

  /**
   * Xóa danh mục. Khi xóa, sẽ gỡ bỏ các tham chiếu tới danh mục này trong Dự án,
   * Worklog, và Plan.
   */
  public async delete(id: number): Promise<void> {
    const category = await this.repo.getById(id);
    if (!category) throw new Error(`Không tìm thấy danh mục #${id} để xóa.`);

    await this.projectRepo.removeCategoryReference(id, category.title);
    await this.worklogRepo.removeCategoryReference(id);
    await this.planRepo.removeCategoryReference(id);
    await this.repo.delete(id);
  }

  private validatePayload(payload: ICategoryInput): void {
    if (!payload.title?.trim()) throw new Error("Tiêu đề là bắt buộc.");
    if (!payload.description?.trim()) throw new Error("Miêu tả là bắt buộc.");
    if (!payload.group?.trim()) throw new Error("Vui lòng chọn nhóm.");
  }

  private async assertUnique(
    title: string,
    group: string,
    excludeId?: number,
  ): Promise<void> {
    const duplicate = await this.repo.checkExists(title, group, excludeId);
    if (duplicate) {
      throw new Error(`Tiêu đề "${title}" đã tồn tại trong nhóm "${group}".`);
    }
  }
}
