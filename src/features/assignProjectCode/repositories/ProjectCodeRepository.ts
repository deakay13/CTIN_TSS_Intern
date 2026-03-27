import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_PROJECT_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IProjectCode, ProjectCodeStatus } from "../models/IProjectCode";
import { buildCodeListTitle, DEFAULT_PROJECT_CODE_STATUS } from "../config/constants";

export interface IProjectCodeInput {
  title: string;
  code?: string;
  status?: ProjectCodeStatus;
  bu: string;
  projectId?: string;
  rejectionReason?: string;
  changeLog?: string;
}

export default class ProjectCodeRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_PROJECT_TARGET_SITE_URL);
  }

  public async getByYear(year: number): Promise<IProjectCode[]> {
    const listTitle = buildCodeListTitle(year);

    const result = await this.getAllItems<any>(listTitle, {
      select: [
        "Id",
        "Title",
        "Code",
        "Status",
        "BU",
        "ProjectId",
        "Author/EMail",
        "Author/Title",
        "ApprovedByBU/Id",
        "ApprovedByBU/Title",
        "ApprovedByBUDate",
        "ApprovedByBOD/Id",
        "ApprovedByBOD/Title",
        "ApprovedByBODDate",
        "RejectedBy/Id",
        "RejectedBy/Title",
        "RejectionReason",
        "ChangeLog",
        "Created",
        "Modified",
      ],
      expand: ["Author", "ApprovedByBU", "ApprovedByBOD", "RejectedBy"],
      orderBy: [{ field: "Created", ascending: false }],
    });

    return result.map(this.mapProjectCode);
  }

  public async getCodeById(
    year: number,
    id: number,
  ): Promise<IProjectCode | undefined> {
    const listTitle = buildCodeListTitle(year);

    const item = await this.getItemById<any>(listTitle, id, {
      select: [
        "Id",
        "Title",
        "Code",
        "Status",
        "BU",
        "ProjectId",
        "Author/EMail",
        "Author/Title",
        "ApprovedByBU/Id",
        "ApprovedByBU/Title",
        "ApprovedByBUDate",
        "ApprovedByBOD/Id",
        "ApprovedByBOD/Title",
        "ApprovedByBODDate",
        "RejectedBy/Id",
        "RejectedBy/Title",
        "RejectionReason",
        "ChangeLog",
        "Created",
        "Modified",
      ],
      expand: ["Author", "ApprovedByBU", "ApprovedByBOD", "RejectedBy"],
    });

    return item ? this.mapProjectCode(item) : undefined;
  }

  public async createCode(
    year: number,
    payload: IProjectCodeInput,
  ): Promise<IProjectCode> {
    const listTitle = buildCodeListTitle(year);

    const created = await this.addItem<any>(listTitle, {
      Title: payload.title,
      Code: payload.code || "",
      Status: payload.status || DEFAULT_PROJECT_CODE_STATUS,
      BU: payload.bu,
      ProjectId: payload.projectId || "",
    });

    return this.mapProjectCode(created);
  }

  public async updateCode(
    year: number,
    id: number,
    payload: Partial<IProjectCodeInput>,
  ): Promise<IProjectCode> {
    const listTitle = buildCodeListTitle(year);
    const data: Record<string, any> = {};

    if (payload.title !== undefined) data.Title = payload.title;
    if (payload.code !== undefined) data.Code = payload.code;
    if (payload.status !== undefined) data.Status = payload.status;
    if (payload.bu !== undefined) data.BU = payload.bu;
    if (payload.projectId !== undefined) data.ProjectId = payload.projectId;
    if (payload.rejectionReason !== undefined)
      data.RejectionReason = payload.rejectionReason;
    if (payload.changeLog !== undefined)
      data.ChangeLog = payload.changeLog;

    const updated = await this.updateItem<any>(listTitle, id, data);
    return this.mapProjectCode(updated);
  }

  public async deleteCode(year: number, id: number): Promise<void> {
    const listTitle = buildCodeListTitle(year);
    await this.deleteItem(listTitle, id);
  }

  public extractDistinctBUs(items: IProjectCode[]): string[] {
    const buSet = new Set<string>();
    for (const item of items) {
      if (item.bu) buSet.add(item.bu);
    }
    return Array.from(buSet).sort();
  }

  public async approveCode(
    year: number,
    id: number,
    status: ProjectCodeStatus,
    approvalData: {
      approverField: "ApprovedByBUId" | "ApprovedByBODId";
      dateField: "ApprovedByBUDate" | "ApprovedByBODDate";
      approverId: number;
      code?: string;
    },
  ): Promise<IProjectCode> {
    const listTitle = buildCodeListTitle(year);
    const data: Record<string, any> = {
      Status: status,
      [approvalData.approverField]: approvalData.approverId,
      [approvalData.dateField]: new Date().toISOString(),
    };
    if (approvalData.code) {
      data.Code = approvalData.code;
    }
    const updated = await this.updateItem<any>(listTitle, id, data);
    return this.mapProjectCode(updated);
  }

  public async rejectCode(
    year: number,
    id: number,
    rejectedById: number,
    reason: string,
  ): Promise<IProjectCode> {
    const listTitle = buildCodeListTitle(year);
    const data: Record<string, any> = {
      Status: "Rejected" as ProjectCodeStatus,
      RejectedById: rejectedById,
      RejectionReason: reason,
    };
    const updated = await this.updateItem<any>(listTitle, id, data);
    return this.mapProjectCode(updated);
  }

  private mapProjectCode = (item: any): IProjectCode => ({
    id: item.Id || item.ID || 0,
    title: item.Title || "",
    code: item.Code || "",
    status: (item.Status || DEFAULT_PROJECT_CODE_STATUS) as ProjectCodeStatus,
    bu: item.BU || "",
    projectId: item.ProjectId || "",
    authorEmail: item.Author?.EMail || item.Author?.Email || undefined,
    authorName: item.Author?.Title || undefined,
    approvedByBU: this.mapUser(item.ApprovedByBU),
    approvedByBUDate: item.ApprovedByBUDate || undefined,
    approvedByBOD: this.mapUser(item.ApprovedByBOD),
    approvedByBODDate: item.ApprovedByBODDate || undefined,
    rejectedBy: this.mapUser(item.RejectedBy),
    rejectionReason: item.RejectionReason || undefined,
    changeLog: item.ChangeLog || undefined,
    created: item.Created || undefined,
    modified: item.Modified || undefined,
  });
}
