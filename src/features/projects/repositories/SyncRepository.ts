import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import {
  ENV_PROJECT_CODE_LIST_PREFIX,
  ENV_PROJECT_DETAIL_LIST_PREFIX,
  ENV_PROJECT_TARGET_SITE_URL,
} from "@config/EnvConfig";
import { createLogger } from "@core/helper";
import type { IAPCProject, IAPCProjectCode } from "../models/IApcProject";

export interface IAPCProjectDetailSPItem {
  Id: number;
  Title?: string | null;
  ProjectName?: string | null;
  Investor?: string | null;
  Description?: string | null;
  ProjectId?: string | null;
  SCCCode?: string | null;
  AM?: {
    EMail?: string | null;
    Email?: string | null;
    Title?: string | null;
  } | null;
  Created?: string;
}

export interface IAPCProjectCodeSPItem {
  Id: number;
  ProjectId?: string | null;
  Status?: string | null;
  Code?: string | null;
  Created?: string;
  Modified?: string;
}

const logger = createLogger("SyncRepository");

const DETAIL_LIST_PREFIX = ENV_PROJECT_DETAIL_LIST_PREFIX || "LST_Projects";
const CODE_LIST_PREFIX = ENV_PROJECT_CODE_LIST_PREFIX || "LST_ProjectCode";
const LOOKUP_CHUNK_SIZE = 20;

function buildDetailListTitle(year: number, bu: string): string {
  return `${DETAIL_LIST_PREFIX}_${year}_${bu}`;
}

function buildCodeListTitle(year: number): string {
  return `${CODE_LIST_PREFIX}_${year}`;
}

function escapeODataValue(value: string): string {
  return value.replace(/'/g, "''");
}

function chunkValues<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

export default class SyncRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_PROJECT_TARGET_SITE_URL);
  }

  public async searchCandidates(
    amEmail: string,
    bu: string,
    customer: string,
    year: number,
  ): Promise<IAPCProject[]> {
    const listTitle = buildDetailListTitle(year, bu);
    try {
      const items = await this.getAllItems<IAPCProjectDetailSPItem>(listTitle, {
        filter: "IsDeleted ne 1",
        select: [
          "Id",
          "Title",
          "ProjectName",
          "Investor",
          "Description",
          "ProjectId",
          "SCCCode",
          "AM/EMail",
          "AM/Title",
          "Created",
        ],
        expand: ["AM"],
      });

      const normalizedAm = amEmail.toLowerCase();
      const normalizedCustomer = customer.toLowerCase().trim();

      return items
        .filter((item) => {
          const itemAmEmail = (item.AM?.EMail || item.AM?.Email || "").toLowerCase();
          const itemCustomer = (item.Investor || "").toLowerCase();
          const amMatch = !amEmail || itemAmEmail === normalizedAm;
          const customerMatch =
            !customer ||
            itemCustomer.includes(normalizedCustomer) ||
            normalizedCustomer.includes(itemCustomer);

          return amMatch && customerMatch;
        })
        .map((item): IAPCProject => ({
          id: item.Id || 0,
          projectId: item.ProjectId || "",
          projectName: item.ProjectName || item.Title || "",
          investor: item.Investor || "",
          bu,
          amEmail: item.AM?.EMail || item.AM?.Email || undefined,
          amName: item.AM?.Title || undefined,
          sccCode: item.SCCCode || undefined,
          description: item.Description || undefined,
          created: item.Created || undefined,
        }));
    } catch (err) {
      logger.error(`searchCandidates(year=${year}, bu=${bu}) error:`, err);
      return [];
    }
  }

  public async getProjectCodeStatus(
    identifier: string,
    year: number,
  ): Promise<IAPCProjectCode | null> {
    if (!identifier) return null;

    const statusMap = await this.getProjectCodeStatusMap([identifier], year);
    return statusMap.get(identifier) || null;
  }

  public async getProjectCodeStatusMap(
    identifiers: string[],
    year: number,
  ): Promise<Map<string, IAPCProjectCode>> {
    const normalizedIdentifiers = Array.from(
      new Set(
        identifiers
          .map((identifier) => identifier?.trim())
          .filter((identifier): identifier is string => !!identifier),
      ),
    );

    if (normalizedIdentifiers.length === 0) {
      return new Map();
    }

    const listTitle = buildCodeListTitle(year);
    const requested = new Set(normalizedIdentifiers);
    const statusByIdentifier = new Map<string, IAPCProjectCode>();

    try {
      for (const chunk of chunkValues(normalizedIdentifiers, LOOKUP_CHUNK_SIZE)) {
        try {
          const filter = chunk
            .map((identifier) => {
              const escaped = escapeODataValue(identifier);
              return `(ProjectId eq '${escaped}' or Code eq '${escaped}')`;
            })
            .join(" or ");

          const items = await this.getAllItems<IAPCProjectCodeSPItem>(listTitle, {
            filter,
            select: ["Id", "ProjectId", "Status", "Code", "Created", "Modified"],
            orderBy: [{ field: "Created", ascending: false }],
          });

          for (const item of items) {
            const mappedItem = this.mapProjectCode(item);
            const candidateKeys = [mappedItem.projectId, mappedItem.code].filter(
              (value): value is string => !!value && requested.has(value),
            );

            for (const key of candidateKeys) {
              const current = statusByIdentifier.get(key);
              const currentTime = current?.created ? new Date(current.created).getTime() : -1;
              const nextTime = mappedItem.created ? new Date(mappedItem.created).getTime() : -1;

              if (!current || nextTime >= currentTime) {
                statusByIdentifier.set(key, mappedItem);
              }
            }
          }
        } catch (chunkErr) {
          logger.error(`getProjectCodeStatusMap chunk error (year=${year}):`, chunkErr);
        }
      }
    } catch (err) {
      logger.error(`getProjectCodeStatusMap(year=${year}) error:`, err);
    }

    return statusByIdentifier;
  }

  public async getProjectByProjectId(
    projectId: string,
    bu: string,
    year: number,
  ): Promise<IAPCProject | null> {
    if (!projectId) return null;

    const listTitle = buildDetailListTitle(year, bu);
    try {
      const escapedProjectId = escapeODataValue(projectId);
      const items = await this.getAllItems<IAPCProjectDetailSPItem>(listTitle, {
        filter: `ProjectId eq '${escapedProjectId}'`,
        select: [
          "Id",
          "Title",
          "ProjectName",
          "Investor",
          "ProjectId",
          "SCCCode",
          "Description",
          "AM/EMail",
          "AM/Title",
          "Created",
        ],
        expand: ["AM"],
      });

      if (!items || items.length === 0) return null;

      const item = items[0];
      return {
        id: item.Id || 0,
        projectId: item.ProjectId || "",
        projectName: item.ProjectName || item.Title || "",
        investor: item.Investor || "",
        bu,
        amEmail: item.AM?.EMail || item.AM?.Email || undefined,
        amName: item.AM?.Title || undefined,
        sccCode: item.SCCCode || undefined,
        description: item.Description || undefined,
        created: item.Created || undefined,
      };
    } catch (err) {
      logger.error(`getProjectByProjectId(${projectId}) error:`, err);
      return null;
    }
  }

  private mapProjectCode(item: IAPCProjectCodeSPItem): IAPCProjectCode {
    return {
      id: item.Id || 0,
      projectId: item.ProjectId || "",
      status: item.Status || "Draft",
      code: item.Code || undefined,
      created: item.Created || undefined,
      modified: item.Modified || undefined,
    };
  }
}
