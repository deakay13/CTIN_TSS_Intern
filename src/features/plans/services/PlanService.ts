import type PlanRepository from "../repositories/PlanRepository";
import type { IPlan, IPlanInput } from "../models/IPlan";
import { createLogger } from "@core/helper";

const logger = createLogger("PlanService");

export default class PlanService {
  constructor(private readonly repo: PlanRepository) {}

  public async getByCreator(email: string): Promise<IPlan[]> {
    return this.repo.getByCreator(email);
  }

  public async getById(id: number): Promise<IPlan | undefined> {
    return this.repo.getById(id);
  }

  public async create(payload: IPlanInput): Promise<IPlan> {
    this.validate(payload);
    return this.repo.create(payload);
  }

  public async update(id: number, payload: IPlanInput): Promise<IPlan> {
    this.validate(payload);
    return this.repo.update(id, payload);
  }

  public async delete(id: number): Promise<void> {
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
}
