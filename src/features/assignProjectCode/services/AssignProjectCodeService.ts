import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ProjectCodeRepository, {
  type IProjectCodeInput,
} from "../repositories/ProjectCodeRepository";
import ProjectRepository, {
  type IProjectInput,
  type IBUFetchResult,
} from "../repositories/ProjectRepository";
import type { IProjectCode, ProjectCodeStatus } from "../models/IProjectCode";
import type { IProject } from "../models/IProject";
import type { IMergedProjectItem } from "../models/IMergedProjectItem";
import type { ISharePointAttachment } from "@core/models";
import { UserRole, type IChangeLogEntry } from "../config/constants";
import { createLogger } from "@core/helper";
import { removeVietnameseTones } from "@core/helper/dataHelper";

const logger = createLogger("MergeService");

const TYPE_OF_BUSINESS_CODE_MAP: Record<string, string> = {
  HH: "HH",
  DV: "DV",
  HD: "HD",
  HANGHOA: "HH",
  DICHVU: "DV",
  HANGHOADICHVU: "HD",
};

export default class AssignProjectCodeService {
  private codeRepo: ProjectCodeRepository;
  private projectRepo: ProjectRepository;

  constructor(context: WebPartContext) {
    this.codeRepo = new ProjectCodeRepository(context);
    this.projectRepo = new ProjectRepository(context);
  }

  public async getMergedItemsByYear(
    year: number,
  ): Promise<{ items: IMergedProjectItem[]; failedBUs: string[] }> {
    const codeItems = await this.codeRepo.getByYear(year);
    const buList = this.codeRepo.extractDistinctBUs(codeItems);

    const buResults = await this.projectRepo.getAllByYear(year, buList);
    const failedBUs = buResults
      .filter((r) => r.status === "rejected")
      .map((r) => r.bu);
    const allProjects = buResults.flatMap((r) => r.items);

    const projectMap = new Map<string, IProject>();
    for (const p of allProjects) {
      if (p.projectId) projectMap.set(p.projectId, p);
    }

    logger.table({
      codeItems: codeItems.length,
      allProjects: allProjects.length,
      projectMapSize: projectMap.size,
      failedBUs,
    });

    const items = codeItems.map((code) => {
      const detail = code.projectId
        ? projectMap.get(code.projectId)
        : undefined;

      if (!detail) {
        logger.warn(`Code #${code.id} (projectId="${code.projectId}") → không tìm thấy project detail`);
      }

      return {
        ...code,
        projectDetailId: detail?.id,
        projectName: detail?.projectName,
        investor: detail?.investor,
        otherCustomer: detail?.otherCustomer,
        typeOfBusiness: detail?.typeOfBusiness,
        description: detail?.description,
        budget: detail?.budget,
        procurementMethod: detail?.procurementMethod,
        am: detail?.am,
        authorEmail: code.authorEmail,
        authorName: code.authorName,
      };
    });

    return { items, failedBUs };
  }

  public async getCodesByYear(year: number): Promise<IProjectCode[]> {
    return this.codeRepo.getByYear(year);
  }

  public async getCodeById(
    year: number,
    id: number,
  ): Promise<IProjectCode | undefined> {
    return this.codeRepo.getCodeById(year, id);
  }

  public async createCode(
    year: number,
    payload: IProjectCodeInput,
  ): Promise<IProjectCode> {
    return this.codeRepo.createCode(year, payload);
  }

  public async updateCode(
    year: number,
    id: number,
    payload: Partial<IProjectCodeInput>,
  ): Promise<IProjectCode> {
    return this.codeRepo.updateCode(year, id, payload);
  }

  public async deleteCode(
    year: number,
    id: number,
    bu?: string,
    projectDetailId?: number,
  ): Promise<void> {
    await this.codeRepo.deleteCode(year, id);
    if (bu && projectDetailId) {
      await this.projectRepo.deleteProject(year, bu, projectDetailId);
    }
  }

  public extractDistinctBUs(items: IProjectCode[]): string[] {
    return this.codeRepo.extractDistinctBUs(items);
  }

  public async getProjectsByYearAndBU(
    year: number,
    bu: string,
  ): Promise<IProject[]> {
    return this.projectRepo.getByYearAndBU(year, bu);
  }

  public async getAllProjectsByYear(
    year: number,
    buList: string[],
  ): Promise<IBUFetchResult[]> {
    return this.projectRepo.getAllByYear(year, buList);
  }

  public async getProjectById(
    year: number,
    bu: string,
    id: number,
  ): Promise<IProject | undefined> {
    return this.projectRepo.getProjectById(year, bu, id);
  }

  public async createProject(
    year: number,
    bu: string,
    payload: IProjectInput,
  ): Promise<IProject> {
    return this.projectRepo.createProject(year, bu, payload);
  }

  public async updateProject(
    year: number,
    bu: string,
    id: number,
    payload: Partial<IProjectInput>,
  ): Promise<IProject> {
    return this.projectRepo.updateProject(year, bu, id, payload);
  }

  public async deleteProject(
    year: number,
    bu: string,
    id: number,
  ): Promise<void> {
    return this.projectRepo.deleteProject(year, bu, id);
  }

  /**
   * Resolve user email → correct userId on the PROJECT target site.
   */
  public async resolveUserId(loginName: string): Promise<number> {
    return this.projectRepo.resolveUserId(loginName);
  }


  // ── Attachments ──────────────────────────────────────────────────────────────

  public async getProjectAttachments(
    year: number,
    bu: string,
    itemId: number,
  ): Promise<ISharePointAttachment[]> {
    return this.projectRepo.getProjectAttachments(year, bu, itemId);
  }

  public async uploadProjectAttachment(
    year: number,
    bu: string,
    itemId: number,
    fileName: string,
    content: Blob | ArrayBuffer,
  ): Promise<ISharePointAttachment> {
    return this.projectRepo.uploadProjectAttachment(
      year,
      bu,
      itemId,
      fileName,
      content,
    );
  }

  public async deleteProjectAttachment(
    year: number,
    bu: string,
    itemId: number,
    fileName: string,
  ): Promise<void> {
    return this.projectRepo.deleteProjectAttachment(year, bu, itemId, fileName);
  }

  // ── Approval Workflow ────────────────────────────────────────────────────────

  public async approve(
    year: number,
    codeId: number,
    approverId: number,
    userRole: string,
    currentStatus: ProjectCodeStatus,
    bu: string,
    typeOfBusiness: string,
  ): Promise<IProjectCode> {
    // ── Guard: Kiểm tra đơn đã có code hoặc status đã đổi (chống double-approve) ──
    const existing = await this.codeRepo.getCodeById(year, codeId);
    if (existing?.code) {
      logger.warn(`[approve] Item #${codeId} đã có code "${existing.code}", bỏ qua.`);
      return existing;
    }
    if (existing && existing.status !== currentStatus) {
      logger.warn(`[approve] Item #${codeId} status đã đổi: expected="${currentStatus}", actual="${existing.status}", bỏ qua.`);
      return existing;
    }

    const isBUStep =
      currentStatus === "PendingBUApproval" || currentStatus === "Submitted";

    if (isBUStep) {
      return this.codeRepo.approveCode(year, codeId, "PendingBODApproval", {
        approverField: "ApprovedByBUId",
        dateField: "ApprovedByBUDate",
        approverId,
      });
    }

    // BOD approval — generate project code
    const code = await this.generateProjectCode(year, bu, typeOfBusiness);
    return this.codeRepo.approveCode(year, codeId, "Approved", {
      approverField: "ApprovedByBODId",
      dateField: "ApprovedByBODDate",
      approverId,
      code,
    });
  }

  public async reject(
    year: number,
    codeId: number,
    rejectedById: number,
    reason: string,
  ): Promise<IProjectCode> {
    return this.codeRepo.rejectCode(year, codeId, rejectedById, reason);
  }

  public async generateProjectCode(
    year: number,
    bu: string,
    typeOfBusiness: string,
  ): Promise<string> {
    const freshItems = await this.codeRepo.getByYear(year);
    const approvedCount = freshItems.filter(
      (item) => item.status === "Approved" && item.code,
    ).length;

    const buNum = bu.replace(/\D/g, "").charAt(0) || "0";
    const typeAbbr = this.resolveTypeAbbr(typeOfBusiness);
    const yearSuffix = String(year).slice(-2);
    const seq = String(approvedCount + 1).padStart(3, "0");

    return `${buNum}${typeAbbr}${yearSuffix}${seq}`;
  }

  private resolveTypeAbbr(typeOfBusiness: string): string {
    const normalized = removeVietnameseTones(typeOfBusiness || "")
      .toUpperCase()
      .trim();
    const compact = normalized.replace(/[^A-Z0-9]/g, "");

    if (!compact) return "XX";

    const mapped = TYPE_OF_BUSINESS_CODE_MAP[compact];
    if (mapped) return mapped;

    return compact.substring(0, 2).padEnd(2, "X");
  }

  public async createCodeWithAutoApproval(
    year: number,
    payload: IProjectCodeInput,
    typeOfBusiness: string,
  ): Promise<IProjectCode> {
    const created = await this.codeRepo.createCode(year, {
      ...payload,
      code: "",
    });
    const code = await this.generateProjectCode(
      year,
      payload.bu,
      typeOfBusiness,
    );
    return this.codeRepo.updateCode(year, created.id, { code });
  }

  public async updateCodeWithAutoApproval(
    year: number,
    id: number,
    payload: Partial<IProjectCodeInput>,
    typeOfBusiness: string,
  ): Promise<IProjectCode> {
    // ── Guard: Kiểm tra đơn đã có code chưa (chống double auto-approve) ──
    const existing = await this.codeRepo.getCodeById(year, id);
    if (existing?.code) {
      logger.warn(`[updateCodeWithAutoApproval] Item #${id} đã có code "${existing.code}", bỏ qua.`);
      return existing;
    }

    const updated = await this.codeRepo.updateCode(year, id, {
      ...payload,
      code: "",
    });
    const code = await this.generateProjectCode(
      year,
      payload.bu || updated.bu,
      typeOfBusiness,
    );
    return this.codeRepo.updateCode(year, id, { code });
  }

  public async appendChangeLog(
    year: number,
    codeId: number,
    entry: IChangeLogEntry,
  ): Promise<void> {
    const existing = await this.codeRepo.getCodeById(year, codeId);
    let logs: IChangeLogEntry[] = [];
    if (existing?.changeLog) {
      try {
        logs = JSON.parse(existing.changeLog);
      } catch (err) {
        logger.error("Parse ChangeLog error:", err);
      }
    }
    logs.push(entry);
    await this.codeRepo.updateCode(year, codeId, {
      changeLog: JSON.stringify(logs),
    });
  }
}
