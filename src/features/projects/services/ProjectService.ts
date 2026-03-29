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

      case "department": {
        if (!info.departmentCode) return [];
        const deptEmails = await this.deptRepo.getEmailsByDeptCode(info.departmentCode);
        return all.filter((p) => {
          const projectEmails = [
            ...(p.leaderEmail ? [p.leaderEmail.toLowerCase()] : []),
            ...(p.memberEmails || []).map((e) => e.toLowerCase()),
          ];
          return projectEmails.some((e) => deptEmails.includes(e));
        });
      }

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
  ): Promise<IProject> {
    this.validate(payload);
    
    let attempts = 0;
    while (attempts < 3) {
      try {
        const internalCode = await this.generateInternalCode();
        return await this.repo.create({
          ...payload,
          internalCode,
        });
      } catch (err: any) {
        attempts++;
        if (attempts >= 3) {
          logger.error("Failed to create project after 3 attempts due to concurrency:", err);
          throw new Error("Hệ thống đang bận hoặc có xung đột mã dự án, vui lòng thử lại sau.");
        }
        // Random jitter 500ms - 1500ms before retrying
        await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1000));
      }
    }
    throw new Error("Không thể tạo dự án");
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

  public async canEdit(role: SRMRole, project: IProject, userEmail?: string): Promise<boolean> {
    if (role === SRMRole.Manager) return true;
    if (role === SRMRole.UnitManager) {
      // UnitManager can edit if any project member belongs to their department
      if (!userEmail) return false;
      const profile = await this.deptRepo.getEmployeeProfile(userEmail);
      if (!profile?.deptCode) return false;
      const deptEmails = await this.deptRepo.getEmailsByDeptCode(profile.deptCode);
      const projectEmails = [
        ...(project.leaderEmail ? [project.leaderEmail.toLowerCase()] : []),
        ...(project.memberEmails || []).map((e) => e.toLowerCase()),
      ];
      return projectEmails.some((e) => deptEmails.includes(e));
    }
    return false; // Employee: read-only
  }
}
