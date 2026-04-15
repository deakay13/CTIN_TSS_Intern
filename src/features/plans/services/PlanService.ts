import type PlanRepository from "../repositories/PlanRepository";
import type { IPlan, IPlanInput } from "../models/IPlan";
import { createLogger } from "@core/helper";

const logger = createLogger("PlanService");

export default class PlanService {
  constructor(private readonly repo: PlanRepository) {}

  public async getByCreator(email: string): Promise<IPlan[]> {
    return this.repo.getByCreator(email);
  }

  public async getById(id: number, actorEmail: string): Promise<IPlan | undefined> {
    const plan = await this.repo.getById(id);
    if (!plan) return undefined;
    return this.isOwner(plan, actorEmail) ? plan : undefined;
  }

  public async create(payload: IPlanInput): Promise<IPlan> {
    this.validate(payload);
    return this.repo.create(payload);
  }

  public async update(id: number, payload: IPlanInput, actorEmail: string): Promise<IPlan> {
    const existing = await this.repo.getById(id);
    if (!existing) throw new Error("Không tìm thấy kế hoạch.");
    if (!this.isOwner(existing, actorEmail)) {
      throw new Error("Bạn không có quyền chỉnh sửa kế hoạch này.");
    }
    this.validate(payload);
    return this.repo.update(id, payload);
  }

  public async delete(id: number, actorEmail: string): Promise<void> {
    const existing = await this.repo.getById(id);
    if (!existing) throw new Error("Không tìm thấy kế hoạch.");
    if (!this.isOwner(existing, actorEmail)) {
      throw new Error("Bạn không có quyền xóa kế hoạch này.");
    }
    await this.repo.delete(id);
  }

  public validate(payload: IPlanInput): void {
    const errors: string[] = [];
    if (!payload.title?.trim()) errors.push("Tiêu đề kế hoạch là bắt buộc.");
    if (!payload.activityType) errors.push("Loại hoạt động là bắt buộc.");
    if (!payload.content?.trim()) errors.push("Nội dung kế hoạch là bắt buộc.");
    if (!payload.categoryId) errors.push("Danh mục công nghệ là bắt buộc.");
    if (!payload.phaseId) errors.push("Giai đoạn là bắt buộc.");
    if (!payload.statusId) errors.push("Trạng thái là bắt buộc.");
    if (!payload.endDate?.trim()) errors.push("Ngày kết thúc là bắt buộc.");
    if (payload.activityType === "Project") {
      errors.push("Kế hoạch không thể có loại hoạt động là Dự án.");
    }
    if (errors.length > 0) throw new Error(errors.join(" "));
    logger.log("Plan validated successfully");
  }

  private isOwner(plan: IPlan, actorEmail: string): boolean {
    if (!actorEmail) return false;
    return plan.createdByEmail.toLowerCase() === actorEmail.toLowerCase();
  }
}
