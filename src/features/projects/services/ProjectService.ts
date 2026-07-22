import type ProjectRepository from "../repositories/ProjectRepository";
import type { IProject, IProjectInput } from "../models/IProject";
import type DepartmentRepository from "@core/repositories/DepartmentRepository";
import { TSSRole } from "@core/repositories/DepartmentRepository";
import { createLogger } from "@core/helper";
import { CategoryRepository, type ICategory } from "@features/categories";

const logger = createLogger("ProjectService");
const INTERNAL_CODE_SEQUENCE_MAX = 999;

export type ProjectScope = "center" | "department" | "assigned";

export interface IProjectScopeInfo {
  role: TSSRole;
  scope: ProjectScope;
  departmentCode?: string;
}

function stripAccents(str: string): string {
  if (!str) return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function normalizeBusinessUnitCode(value: string): string {
  const clean = stripAccents(value || "BU");
  const norm = clean.trim().replace(/\s+/g, "").toUpperCase();
  if (norm === "VIETLOT") return "BU";
  return norm || "BU";
}

function extractAmCode(value: string): string {
  const clean = stripAccents(value || "AM");
  const norm = (clean.trim().split("@")[0] || clean.trim()).replace(/\s+/g, "").toUpperCase();
  if (norm === "VIETLOT") return "VIETLOT";
  return norm || "AM";
}

function getCreationYearCode(): string {
  return String(new Date().getFullYear()).slice(-2);
}

function formatInternalCodeSequence(value: number): string {
  return String(value).padStart(3, "0");
}

function getRandomInternalCodeSequence(): number {
  return Math.floor(Math.random() * INTERNAL_CODE_SEQUENCE_MAX) + 1;
}

function normalizeInternalCode(value: string | undefined): string {
  return (value || "").trim();
}

// ── Service ───────────────────────────────────────────────────────────────────

export default class ProjectService {
  private categoriesCache: ICategory[] | null = null;

  constructor(
    private readonly repo: ProjectRepository,
    private readonly deptRepo: DepartmentRepository,
  ) { }

  private async ensureCategoriesLoaded(): Promise<ICategory[]> {
    if (this.categoriesCache) return this.categoriesCache;
    const catRepo = new CategoryRepository(this.repo.context);
    this.categoriesCache = await catRepo.getAll();
    return this.categoriesCache;
  }

  // ── Phân quyền & scope ─────────────────────────────────────────────────────

  public async getScopeInfo(email: string): Promise<IProjectScopeInfo> {
    // Parallel: both calls share the same global dept cache
    const [role, profile] = await Promise.all([
      this.deptRepo.getUserTSSRole(email),
      this.deptRepo.getEmployeeProfile(email),
    ]);

    if (role === TSSRole.Manager) {
      return { role, scope: "center", departmentCode: profile?.deptCode };
    }
    if (role === TSSRole.UnitManager) {
      return {
        role,
        scope: "department",
        departmentCode: profile?.deptCode,
      };
    }
    return { role, scope: "assigned", departmentCode: profile?.deptCode };
  }

  // ── Data access (scope-aware) ──────────────────────────────────────────────

  public async getProjectsByScope(
    email: string,
    scopeInfo?: IProjectScopeInfo,
    signal?: AbortSignal,
  ): Promise<IProject[]> {
    await this.ensureCategoriesLoaded();
    const info = scopeInfo ?? (await this.getScopeInfo(email));

    let deptEmails: string[] = [];
    if (info.scope === "department" && info.departmentCode) {
      deptEmails = await this.deptRepo.getEmailsByDeptCode(info.departmentCode);
    }

    return this.repo.getProjectsByScope(info.scope, email, deptEmails, signal);
  }

  public async getById(
    id: number,
    email: string,
    scopeInfo?: IProjectScopeInfo,
  ): Promise<IProject | undefined> {
    await this.ensureCategoriesLoaded();
    const project = await this.repo.getById(id);
    if (!project) return undefined;

    const info = scopeInfo ?? (await this.getScopeInfo(email));
    const canView = await this.canView(info, project, email);
    return canView ? project : undefined;
  }

  // ── Auto-generate mã nội bộ ────────────────────────────────────────────────

  public async generateInternalCode(payload: Pick<IProjectInput, "businessUnitCode" | "am">): Promise<string> {
    const prefix = `${normalizeBusinessUnitCode(payload.businessUnitCode)}${extractAmCode(payload.am)}${getCreationYearCode()}`;

    try {
      const existingCodes = await this.repo.getActiveInternalCodes();
      const usedSequences = new Set(
        existingCodes
          .filter((code) => code.startsWith(prefix))
          .map((code) => code.slice(prefix.length))
          .filter((suffix) => /^\d{3}$/.test(suffix)),
      );

      for (let attempt = 0; attempt < 30; attempt += 1) {
        const sequence = formatInternalCodeSequence(getRandomInternalCodeSequence());
        if (!usedSequences.has(sequence)) {
          return `${prefix}${sequence}`;
        }
      }

      for (let sequenceValue = 1; sequenceValue <= INTERNAL_CODE_SEQUENCE_MAX; sequenceValue += 1) {
        const sequence = formatInternalCodeSequence(sequenceValue);
        if (!usedSequences.has(sequence)) {
          return `${prefix}${sequence}`;
        }
      }

      throw new Error(`Đã dùng hết dải số thứ tự cho tiền tố ${prefix}.`);
    } catch (err) {
      logger.error("generateInternalCode error:", err);
      return `${prefix}${formatInternalCodeSequence(getRandomInternalCodeSequence())}`;
    }
  }

  private async assertInternalCodeAvailable(
    requestedCode: string,
    excludeProjectId?: number,
  ): Promise<void> {
    const activeCodes = await this.repo.getActiveInternalCodes(excludeProjectId);
    const normalizedRequestedCode = requestedCode.toUpperCase();
    const isDuplicate = activeCodes.some(
      (code) => normalizeInternalCode(code).toUpperCase() === normalizedRequestedCode,
    );

    if (isDuplicate) {
      throw new Error(`Mã nội bộ \"${requestedCode}\" đã tồn tại, vui lòng nhập mã khác.`);
    }
  }

  private async resolveInternalCodeForCreate(payload: IProjectInput): Promise<string> {
    const requestedCode = normalizeInternalCode(payload.internalCode);
    if (!requestedCode) {
      return this.generateInternalCode(payload);
    }

    await this.assertInternalCodeAvailable(requestedCode);
    return requestedCode;
  }

  // ── CRUD ───────────────────────────────────────────────────────────────────

  public async create(
    payload: IProjectInput,
    actorEmail: string,
  ): Promise<IProject> {
    await this.assertCanCreate(actorEmail);
    this.validate(payload);

    let attempts = 0;
    while (attempts < 3) {
      try {
        const internalCode = await this.resolveInternalCodeForCreate(payload);
        return await this.repo.create({
          ...payload,
          internalCode,
        });
      } catch (err: any) {
        if (err instanceof Error && /đã tồn tại|da ton tai|already exists/i.test(err.message)) {
          throw err;
        }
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

  public async update(id: number, payload: IProjectInput, actorEmail: string, details?: string): Promise<IProject> {
    this.validate(payload);
    await this.ensureCategoriesLoaded();

    const existingProject = await this.repo.getById(id);
    if (!existingProject) throw new Error("Dự án không tồn tại.");

    const [role, profile] = await Promise.all([
      this.deptRepo.getUserTSSRole(actorEmail),
      this.deptRepo.getEmployeeProfile(actorEmail),
    ]);
    let deptEmails: string[] = [];
    if (profile?.deptCode) {
      deptEmails = await this.deptRepo.getEmailsByDeptCode(profile.deptCode);
    }

    if (!this.canEdit(role, existingProject, actorEmail, deptEmails)) {
      throw new Error("Bạn không có quyền chỉnh sửa dự án này hoặc dự án đã bị khóa (hoàn thành/hủy).");
    }

    if (role === TSSRole.Employee) {
      const oldMembers = [...(existingProject.memberEmails || [])].map(e => e.toLowerCase()).sort();
      const newMembers = [...(payload.memberEmails || [])].map(e => e.toLowerCase()).sort();
      const membersChanged = oldMembers.length !== newMembers.length ||
        oldMembers.some((val, index) => val !== newMembers[index]);

      if (membersChanged) {
        throw new Error("Bạn không có quyền thay đổi thành viên của dự án.");
      }
    }

    const finalPayload: IProjectInput & { internalCode?: string } = { ...payload };

    const buChanged = existingProject.businessUnitCode !== payload.businessUnitCode;
    const amChanged = existingProject.am !== payload.am;
    const requestedCode = normalizeInternalCode(payload.internalCode);
    const existingCode = normalizeInternalCode(existingProject.internalCode);
    const regenerationRequested = payload.regenerateInternalCode === true;

    if (
      regenerationRequested &&
      role !== TSSRole.Manager &&
      role !== TSSRole.UnitManager
    ) {
      throw new Error("Bạn không có quyền sinh lại mã nội bộ của dự án.");
    }

    if (!regenerationRequested && !requestedCode) {
      throw new Error("Mã nội bộ không được để trống khi chỉnh sửa.");
    }

    const internalCodeChanged = requestedCode !== existingCode;
    if (
      !regenerationRequested &&
      internalCodeChanged &&
      role !== TSSRole.Manager &&
      role !== TSSRole.UnitManager
    ) {
      throw new Error("Bạn không có quyền thay đổi mã nội bộ của dự án.");
    }

    let nextInternalCode = existingCode;
    if (regenerationRequested) {
      nextInternalCode = await this.generateInternalCode(payload);
    } else if (internalCodeChanged) {
      await this.assertInternalCodeAvailable(requestedCode, id);
      nextInternalCode = requestedCode;
    } else if (buChanged || amChanged) {
      nextInternalCode = await this.generateInternalCode(payload);
    }
    finalPayload.internalCode = nextInternalCode;

    if (nextInternalCode !== existingCode) {
      const codeChangeMsg = `• Mã nội bộ: "${existingProject.internalCode || ""}" ➔ "${nextInternalCode}"`;
      details = details ? `${details}\n${codeChangeMsg}` : `Chi tiết cập nhật:\n${codeChangeMsg}`;
    }

    return this.repo.update(id, finalPayload, details);
  }

  public async delete(id: number, actorEmail: string): Promise<void> {
    await this.ensureCategoriesLoaded();
    const existingProject = await this.repo.getById(id);
    if (!existingProject) throw new Error("Dự án không tồn tại.");

    const [role, profile] = await Promise.all([
      this.deptRepo.getUserTSSRole(actorEmail),
      this.deptRepo.getEmployeeProfile(actorEmail),
    ]);
    let deptEmails: string[] = [];
    if (profile?.deptCode) {
      deptEmails = await this.deptRepo.getEmailsByDeptCode(profile.deptCode);
    }

    if (!this.canDelete(role, existingProject, actorEmail, deptEmails)) {
      throw new Error("Bạn không có quyền xóa dự án này.");
    }

    await this.repo.delete(id);
  }

  public async followProject(
    id: number,
    syncReference: string,
    details?: string,
    apcProjectName?: string,
  ): Promise<IProject> {
    return this.repo.followProject(id, syncReference, details, apcProjectName);
  }

  public async syncProject(
    id: number,
    syncedProjectId: string,
    details?: string,
    apcProjectName?: string,
  ): Promise<IProject> {
    return this.followProject(id, syncedProjectId, details, apcProjectName);
  }

  // ── Validation ─────────────────────────────────────────────────────────────

  public validate(payload: IProjectInput): void {
    if (!payload.title?.trim()) throw new Error("Tên dự án là bắt buộc."); // PRJ-BR-01
    if (!payload.technologyIds || payload.technologyIds.length === 0)
      throw new Error("Vui lòng chọn ít nhất một công nghệ."); // PRJ-BR-02
    if (!payload.leaderEmail?.trim()) throw new Error("Người phụ trách chính (Leader) là bắt buộc."); // PRJ-BR-03
    if (!payload.milestoneId) throw new Error("Vui lòng chọn giai đoạn dự án."); // PRJ-BR-06
    if (!payload.statusId) throw new Error("Vui lòng chọn kết quả dự án.");
    if (!payload.customer?.trim()) throw new Error("Thông tin khách hàng là bắt buộc."); // PRJ-BR-05
    if (!payload.businessUnitCode?.trim()) throw new Error("Vui lòng chọn Business Unit.");
    if (!payload.am?.trim()) throw new Error("Vui lòng nhập email Account Manager."); // PRJ-BR-04
  }

  // ── Scope edit check ───────────────────────────────────────────────────────

  public canEdit(role: TSSRole, project: IProject, userEmail?: string, deptEmails: string[] = []): boolean {
    if (role === TSSRole.Manager) return true;

    // Check project status lock (IsFinish = true)
    if (this.categoriesCache) {
      const milestone = this.categoriesCache.find((c) => c.id === project.milestoneId);
      const status = this.categoriesCache.find((c) => c.id === project.statusId);
      if (milestone?.isFinish || status?.isFinish) {
        return false; // Only Manager can edit finished projects
      }
    }

    if (role === TSSRole.UnitManager && userEmail) {
      const normalizedUserEmail = userEmail.toLowerCase();
      const isCreator = project.authorEmail?.toLowerCase() === normalizedUserEmail;
      const leaderBelongsToDepartment = !!(
        project.leaderEmail &&
        deptEmails.some(
          (email) => email.toLowerCase() === project.leaderEmail?.toLowerCase(),
        )
      );

      // UnitManager keeps edit/delete rights for projects they created, even
      // when the assigned Leader belongs to another department.
      return isCreator || leaderBelongsToDepartment;
    }

    if (role === TSSRole.Employee && userEmail) {
      return !!(project.leaderEmail && project.leaderEmail.toLowerCase() === userEmail.toLowerCase());
    }

    return false; // read-only
  }

  public canDelete(
    role: TSSRole,
    project: IProject,
    userEmail?: string,
    deptEmails: string[] = [],
  ): boolean {
    if (role === TSSRole.Employee) return false;
    if (!this.canEdit(role, project, userEmail, deptEmails)) return false;
    if (role === TSSRole.Manager) return true;
    if (role !== TSSRole.UnitManager || !userEmail) return false;

    const normalizedUserEmail = userEmail.toLowerCase();
    const isCreator = project.authorEmail?.toLowerCase() === normalizedUserEmail;
    if (isCreator) return true;

    const allowedEmails = new Set(deptEmails.map((email) => email.toLowerCase()));
    return !(project.memberEmails || []).some(
      (email) => !allowedEmails.has(email.toLowerCase()),
    );
  }

  private async assertCanCreate(email: string): Promise<void> {
    const info = await this.getScopeInfo(email);
    if (info.role !== TSSRole.Manager && info.role !== TSSRole.UnitManager) {
      throw new Error("Bạn không có quyền tạo dự án.");
    }
  }

  private async canView(
    scopeInfo: IProjectScopeInfo,
    project: IProject,
    email: string,
  ): Promise<boolean> {
    if (scopeInfo.role === TSSRole.Manager) {
      return true;
    }

    const normalizedEmail = email.toLowerCase();
    const projectEmails = [
      ...(project.leaderEmail ? [project.leaderEmail.toLowerCase()] : []),
      ...(project.memberEmails || []).map((memberEmail) => memberEmail.toLowerCase()),
    ];

    if (projectEmails.includes(normalizedEmail)) {
      return true;
    }

    if (scopeInfo.role === TSSRole.UnitManager) {
      if (project.authorEmail?.toLowerCase() === normalizedEmail) {
        return true;
      }
      if (!scopeInfo.departmentCode) return false;
      const deptEmails = await this.deptRepo.getEmailsByDeptCode(scopeInfo.departmentCode);
      return !!(project.leaderEmail && deptEmails.map(e => e.toLowerCase()).includes(project.leaderEmail.toLowerCase()));
    }

    return false;
  }
}
