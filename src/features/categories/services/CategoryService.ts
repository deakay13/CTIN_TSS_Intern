import type CategoryRepository from "../repositories/CategoryRepository";
import type { ICategoryInput } from "../repositories/CategoryRepository";
import type { ICategory } from "../models/ICategory";
import type DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import { createLogger } from "@core/helper";

const logger = createLogger("CategoryService");

// ── Service ──────────────────────────────────────────────────────────────────

export default class CategoryService {
  constructor(
    private readonly repo: CategoryRepository,
    private readonly deptRepo: DepartmentRepository,
  ) {}

  // ── Phân quyền ─────────────────────────────────────────────────────────────

  /**
   * Lấy SRM role của user cho module CAT.
   * Manager  → CRUD toàn bộ
   * UnitManager → View + Search only
   * Employee → không có quyền vào CAT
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


  // ── CRUD ────────────────────────────────────────────────────────────────────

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
   * Validate và cập nhật. Trả về ICategory đã cập nhật hoặc throw Error.
   */
  public async update(id: number, payload: ICategoryInput): Promise<ICategory> {
    this.validatePayload(payload);
    await this.assertUnique(payload.title, payload.group, id);
    return this.repo.update(id, payload);
  }

  /**
   * Xóa danh mục. Reference trong PRJ sẽ được set null khi PRJ module triển khai.
   */
  public async delete(id: number): Promise<void> {
    // TODO: khi PRJ module triển khai, set null category field trong project records
    await this.repo.delete(id);
  }

  // ── Private ─────────────────────────────────────────────────────────────────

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
    const all = await this.repo.getAll();
    const duplicate = all.find(
      (c) =>
        c.group === group &&
        c.title.trim().toLowerCase() === title.trim().toLowerCase() &&
        c.id !== excludeId,
    );
    if (duplicate) {
      throw new Error(`Tiêu đề "${title}" đã tồn tại trong nhóm "${group}".`);
    }
  }
}
