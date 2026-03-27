import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_PROJECT_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IProject } from "../models/IProject";
import type { ISharePointAttachment } from "@core/models";
import { buildDetailListTitle } from "../config/constants";
import { createLogger } from "@core/helper";

const logger = createLogger("ProjectRepository");

export interface IProjectInput {
  title: string;
  projectName: string;
  investor?: string;
  otherCustomer?: string;
  typeOfBusiness?: string;
  description?: string;
  budget?: number;
  procurementMethod?: string;
  projectYear: number;
  projectId?: string;
  amId?: number;
}

export interface IBUFetchResult {
  bu: string;
  status: "fulfilled" | "rejected";
  items: IProject[];
}

export default class ProjectRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_PROJECT_TARGET_SITE_URL);
  }

  /**
   * Resolve user email → correct userId on the PROJECT target site.
   */
  public async resolveUserId(loginName: string): Promise<number> {
    return this.ensureUser(loginName);
  }

  public async getByYearAndBU(year: number, bu: string): Promise<IProject[]> {
    const listTitle = buildDetailListTitle(year, bu);

    const result = await this.getAllItems<any>(listTitle, {
      filter: "IsDeleted ne 1",
      select: [
        "Id",
        "Title",
        "ProjectName",
        "Investor",
        "OtherCustomer",
        "TypeOfBusiness",
        "Description",
        "Budget",
        "ProcurementMethod",
        "ProjectYear",
        "IsDeleted",
        "AM/Id",
        "AM/Title",
        "AM/EMail",
        "ProjectId",
        "SCCCode",
        "Created",
        "Modified",
      ],
      expand: ["AM"],
      orderBy: [{ field: "Created", ascending: false }],
    });

    return result.map((item: any) => this.mapProject(item, bu));
  }

  public async getAllByYear(
    year: number,
    buList: string[],
  ): Promise<IBUFetchResult[]> {
    const results = await Promise.all(
      buList.map(async (bu): Promise<IBUFetchResult> => {
        try {
          const items = await this.getByYearAndBU(year, bu);
          return { bu, status: "fulfilled", items };
        } catch (err) {
          logger.error(`Lỗi tải BU "${bu}" năm ${year}:`, err);
          return { bu, status: "rejected", items: [] };
        }
      }),
    );
    return results;
  }

  public async getProjectById(
    year: number,
    bu: string,
    id: number,
  ): Promise<IProject | undefined> {
    const listTitle = buildDetailListTitle(year, bu);

    const item = await this.getItemById<any>(listTitle, id, {
      select: [
        "Id",
        "Title",
        "ProjectName",
        "Investor",
        "OtherCustomer",
        "TypeOfBusiness",
        "Description",
        "Budget",
        "ProcurementMethod",
        "ProjectYear",
        "IsDeleted",
        "AM/Id",
        "AM/Title",
        "AM/EMail",
        "ProjectId",
        "SCCCode",
        "Created",
        "Modified",
      ],
      expand: ["AM"],
    });

    return item ? this.mapProject(item, bu) : undefined;
  }

  public async createProject(
    year: number,
    bu: string,
    payload: IProjectInput,
  ): Promise<IProject> {
    const listTitle = buildDetailListTitle(year, bu);

    const data: Record<string, any> = {
      Title: payload.title,
      ProjectName: payload.projectName,
      Investor: payload.investor || "",
      OtherCustomer: payload.otherCustomer || "",
      TypeOfBusiness: payload.typeOfBusiness || "",
      Description: payload.description || "",
      Budget: payload.budget || 0,
      ProcurementMethod: payload.procurementMethod || "",
      ProjectYear: payload.projectYear,
      IsDeleted: false,
      ProjectId: payload.projectId || "",
    };

    if (payload.amId) {
      data.AMId = payload.amId;
    }

    logger.table({
      "[DEBUG AM] payload.amId": payload.amId,
      "[DEBUG AM] data.AMId": data.AMId,
      "[DEBUG AM] listTitle": listTitle,
      "[DEBUG AM] full data": data,
    });

    const created = await this.addItem<any>(listTitle, data);
    return this.mapProject(created, bu);
  }

  public async updateProject(
    year: number,
    bu: string,
    id: number,
    payload: Partial<IProjectInput>,
  ): Promise<IProject> {
    const listTitle = buildDetailListTitle(year, bu);
    const data: Record<string, any> = {};

    if (payload.title !== undefined) data.Title = payload.title;
    if (payload.projectName !== undefined)
      data.ProjectName = payload.projectName;
    if (payload.investor !== undefined) data.Investor = payload.investor;
    if (payload.otherCustomer !== undefined) data.OtherCustomer = payload.otherCustomer;
    if (payload.typeOfBusiness !== undefined)
      data.TypeOfBusiness = payload.typeOfBusiness;
    if (payload.description !== undefined)
      data.Description = payload.description;
    if (payload.budget !== undefined) data.Budget = payload.budget;
    if (payload.procurementMethod !== undefined)
      data.ProcurementMethod = payload.procurementMethod;
    if (payload.projectYear !== undefined)
      data.ProjectYear = payload.projectYear;
    if (payload.projectId !== undefined) data.ProjectId = payload.projectId;
    if (payload.amId !== undefined) data.AMId = payload.amId;

    const updated = await this.updateItem<any>(listTitle, id, data);
    return this.mapProject(updated, bu);
  }

  public async deleteProject(
    year: number,
    bu: string,
    id: number,
  ): Promise<void> {
    const listTitle = buildDetailListTitle(year, bu);
    await this.updateItem(listTitle, id, { IsDeleted: true });
  }

  // ── Attachments ──────────────────────────────────────────────────────────────

  public async getProjectAttachments(
    year: number,
    bu: string,
    itemId: number,
  ): Promise<ISharePointAttachment[]> {
    const listTitle = buildDetailListTitle(year, bu);
    return this.getAttachments(listTitle, itemId);
  }

  public async uploadProjectAttachment(
    year: number,
    bu: string,
    itemId: number,
    fileName: string,
    content: Blob | ArrayBuffer,
  ): Promise<ISharePointAttachment> {
    const listTitle = buildDetailListTitle(year, bu);
    return this.uploadAttachment(listTitle, itemId, fileName, content);
  }

  public async deleteProjectAttachment(
    year: number,
    bu: string,
    itemId: number,
    fileName: string,
  ): Promise<void> {
    const listTitle = buildDetailListTitle(year, bu);
    return this.deleteAttachment(listTitle, itemId, fileName);
  }

  private mapProject = (item: any, bu: string): IProject => ({
    id: item.Id || item.ID || 0,
    title: item.Title || "",
    projectName: item.ProjectName || "",
    investor: item.Investor || "",
    otherCustomer: item.OtherCustomer || "",
    typeOfBusiness: item.TypeOfBusiness || "",
    description: item.Description || "",
    budget: Number(item.Budget) || 0,
    procurementMethod: item.ProcurementMethod || "",
    projectYear: Number(item.ProjectYear) || 0,
    isDeleted: this.normalizeBoolean(item.IsDeleted),
    am: this.mapUser(item.AM),
    projectId: item.ProjectId || "",
    sccCode: item.SCCCode || "",
    bu,
    created: item.Created || undefined,
    modified: item.Modified || undefined,
  });
}
