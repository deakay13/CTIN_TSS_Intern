import type { IProjectPo, IProjectPoDraft } from "../models/IProjectPo";
import { ProjectPoRepository } from "../repositories/ProjectPoRepository";

// ponytail: fixed worker count; revisit only if SharePoint throttling telemetry requires adaptive concurrency.
const PROJECT_PO_ASSIGNMENT_CONCURRENCY = 4;

export class ProjectPoService {
  public constructor(private readonly repository: ProjectPoRepository) {}
  public listForProject(projectId: number): Promise<IProjectPo[]> { return this.repository.listForProject(projectId); }
  public async listSupportPeriods(projectId: number) {
    const periods = await this.repository.listSupportPeriods(projectId);
    return periods.map(period => ({ ...period, source: "relation" as const }));
  }

  public async save(projectId: number, draft: IProjectPoDraft, id?: number): Promise<IProjectPo> {
    if (!Number.isInteger(projectId) || projectId <= 0) throw new Error("Dự án không hợp lệ.");
    if (!draft.poCode.trim()) throw new Error("Mã PO là bắt buộc.");
    if (draft.serviceStartAt && draft.serviceEndAt && draft.serviceStartAt > draft.serviceEndAt) throw new Error("Ngày bắt đầu PO không được sau ngày kết thúc PO.");
    const existing = await this.repository.listForProject(projectId);
    if (existing.some(item => item.id !== id && item.poCode.trim().toLocaleLowerCase() === draft.poCode.trim().toLocaleLowerCase())) throw new Error("Mã PO đã tồn tại trong dự án này.");
    return this.repository.save(projectId, draft, id);
  }

  public async assignDevices(projectId: number, projectPoId: number, deviceIds: readonly number[]): Promise<void> {
    const pos = await this.repository.listForProject(projectId);
    if (!pos.some(item => item.id === projectPoId)) throw new Error("PO không thuộc dự án đã chọn.");
    const assignments = await this.repository.getActiveAssignments(projectId);
    const requested = Array.from(new Set(deviceIds.map(Number).filter(id => Number.isInteger(id) && id > 0)));
    const pending = requested.filter(deviceId => !assignments.some(item => item.projectPoId === projectPoId && item.deviceId === deviceId));
    let nextIndex = 0;
    const runNext = async (): Promise<void> => {
      const deviceId = pending[nextIndex++];
      if (deviceId === undefined) return;
      await this.repository.ensureAssignment(projectId, projectPoId, deviceId);
      await runNext();
    };
    const workerCount = Math.min(PROJECT_PO_ASSIGNMENT_CONCURRENCY, pending.length);
    await Promise.all(Array.from({ length: workerCount }, () => runNext()));
  }
}
