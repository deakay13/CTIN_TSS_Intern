import type ProjectRepository from "../repositories/ProjectRepository";
import type { IProject, IProjectInput } from "../models/IProject";
import type DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import { createLogger } from "@core/helper";

const logger = createLogger("ProjectService");

export type ProjectScope = "center" | "department" | "assigned";

export interface IProjectScopeInfo {
  role: SRMRole;
  scope: ProjectScope;
  departmentCode?: string;
}

// ── Service ───────────────────────────────────────────────────────────────────

export default class ProjectService {
  constructor(
    private readonly repo: ProjectRepository,
    private readonly deptRepo: DepartmentRepository,
  ) {}

  // ── Phân quyền & scope ─────────────────────────────────────────────────────

  public async getScopeInfo(email: string): Promise<IProjectScopeInfo> {
    const role = await this.deptRepo.getUserSRMRole(email);
    if (role === SRMRole.Manager) {
      return { role, scope: "center" };
    }
    if (role === SRMRole.UnitManager) {
      const profile = await this.deptRepo.getEmployeeProfile(email);
      return {
        role,
        scope: "department",
        departmentCode: profile?.deptCode,
      };
    }
    return { role, scope: "assigned" };
  }

  // ── Data access (scope-aware) ──────────────────────────────────────────────

  public async getProjectsByScope(
    email: string,
    scopeInfo?: IProjectScopeInfo,
  ): Promise<IProject[]> {
    const info = scopeInfo ?? (await this.getScopeInfo(email));
    const all = await this.repo.getAll();

    switch (info.scope) {
      case "center":
        return all;

      case "department":
        return all.filter(
          (p) => p.departmentCode === info.departmentCode,
        );

      case "assigned":
        return all.filter(
          (p) =>
            p.leaderEmail?.toLowerCase() === email.toLowerCase() ||
            p.memberEmails?.some((e) => e.toLowerCase() === email.toLowerCase()),
        );

      default:
        return [];
    }
  }

  public async getById(id: number): Promise<IProject | undefined> {
    return this.repo.getById(id);
  }

  // ── Auto-generate mã nội bộ ────────────────────────────────────────────────

  public async generateInternalCode(): Promise<string> {
    try {
      const lastCode = await this.repo.getLastInternalCode();
      if (!lastCode) return "PRJ-001";
      const match = lastCode.match(/(\d+)$/);
      if (!match) return "PRJ-001";
      const nextNum = parseInt(match[1], 10) + 1;
      return `PRJ-${String(nextNum).padStart(3, "0")}`;
    } catch (err) {
      logger.error("generateInternalCode error:", err);
      return `PRJ-${Date.now()}`;
    }
  }

  // ── CRUD ───────────────────────────────────────────────────────────────────

  public async create(
    payload: IProjectInput,
    creatorDeptCode?: string,
  ): Promise<IProject> {
    this.validate(payload);
    const internalCode = await this.generateInternalCode();
    return this.repo.create({
      ...payload,
      internalCode,
      departmentCode: creatorDeptCode,
    });
  }

  public async update(id: number, payload: IProjectInput): Promise<IProject> {
    this.validate(payload);
    return this.repo.update(id, payload);
  }

  public async delete(id: number): Promise<void> {
    await this.repo.delete(id);
  }

  // ── Validation ─────────────────────────────────────────────────────────────

  public validate(payload: IProjectInput): void {
    if (!payload.title?.trim()) throw new Error("Tên dự án là bắt buộc."); // PRJ-BR-01
    if (!payload.technologyIds || payload.technologyIds.length === 0)
      throw new Error("Vui lòng chọn ít nhất một công nghệ."); // PRJ-BR-02
    if (!payload.milestoneId) throw new Error("Vui lòng chọn giai đoạn dự án."); // PRJ-BR-06
    if (!payload.progressId) throw new Error("Vui lòng chọn tiến độ dự án."); // PRJ-BR-07
    if (!payload.statusId) throw new Error("Vui lòng chọn trạng thái dự án.");
    if (!payload.customer?.trim()) throw new Error("Thông tin khách hàng là bắt buộc."); // PRJ-BR-05
    if (!payload.businessUnitCode?.trim()) throw new Error("Vui lòng chọn Business Unit.");
    if (!payload.am?.trim()) throw new Error("Vui lòng nhập email Account Manager."); // PRJ-BR-04
    if (!payload.leaderEmail) throw new Error("Vui lòng chọn người phụ trách chính."); // PRJ-BR-03
  }

  // ── Scope edit check ───────────────────────────────────────────────────────

  public canEdit(role: SRMRole, project: IProject, userDeptCode?: string): boolean {
    if (role === SRMRole.Manager) return true;
    if (role === SRMRole.UnitManager) {
      return project.departmentCode === userDeptCode;
    }
    return false; // Employee: read-only
  }
}
