import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import {
  ENV_HRM_TARGET_SITE_URL,
  ENV_DEPAMENTS_TITLES_LIST_TITLE,
  ENV_EMPLOYEES_LIST_TITLE,
} from "@config/EnvConfig";
import { VIEWER_CONFIG_LIST_TITLE } from "../config/constants";
import { createLogger } from "@core/helper";

const logger = createLogger("DepartmentRepository");

// ── Interfaces ─────────────────────────────────────────────────────────────────

export interface IDepartmentSPItem {
  Id: number;
  Title: string;
  Code: string;
  ParentDepartment?: { Id: number };
  Members?: { results?: { EMail: string; Title?: string }[] };
  Manager?: { results?: { EMail: string; Title?: string }[] };
  DeputyManager?: { results?: { EMail: string; Title?: string }[] };
  Collaborators?: { results?: { EMail: string; Title?: string }[] };
}

export interface IBUMember {
  email: string;
  displayName: string;
  buCode: string;
}

export interface IEmployeeProfile {
  name: string;
  email: string;
  jobTitle?: string;
  deptLevel1?: string;
  deptLevel2?: string;
  deptCode?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function hasEmail(
  field: { results?: { EMail: string; Title?: string }[] } | undefined,
  email: string,
): boolean {
  if (!field) return false;
  const people = Array.isArray(field.results)
    ? field.results
    : Array.isArray(field)
      ? field
      : [];
  return people.some((u) => u.EMail?.toLowerCase() === email);
}

// ── Repository (Data Access Only) ──────────────────────────────────────────────

export default class DepartmentRepository extends ListRepository {
  private readonly deptListTitle: string;
  private readonly empListTitle: string;
  private deptCache: IDepartmentSPItem[] | null = null;
  private viewerEmailsCache: { emails: string[]; fetchedAt: number } | null =
    null;
  private static readonly VIEWER_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  constructor(context: WebPartContext) {
    super(context, ENV_HRM_TARGET_SITE_URL);
    this.deptListTitle =
      ENV_DEPAMENTS_TITLES_LIST_TITLE || "LST_Departments";
    this.empListTitle = ENV_EMPLOYEES_LIST_TITLE || "LST_Employees";
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  public async getViewerEmails(): Promise<string[]> {
    const now = Date.now();
    if (
      this.viewerEmailsCache &&
      now - this.viewerEmailsCache.fetchedAt <
        DepartmentRepository.VIEWER_CACHE_TTL_MS
    ) {
      return this.viewerEmailsCache.emails;
    }

    try {
      const items = await this.getAllItems<any>(VIEWER_CONFIG_LIST_TITLE, {
        select: ["Email"],
        top: 100,
      });

      const emails = items
        .map((item: any) => (item.Email as string)?.toLowerCase())
        .filter(Boolean);

      this.viewerEmailsCache = { emails, fetchedAt: now };
      logger.table({
        label: "getViewerEmails",
        count: emails.length,
        emails,
      });
      return emails;
    } catch (err) {
      logger.error("getViewerEmails error:", err);
      return this.viewerEmailsCache?.emails ?? [];
    }
  }

  public async getAllDepartments(): Promise<IDepartmentSPItem[]> {
    if (this.deptCache) return this.deptCache;
    try {
      const items = await this.getAllItems<any>(this.deptListTitle, {
        select: [
          "Id",
          "Title",
          "Code",
          "ParentDepartment/Id",
          "Members/EMail",
          "Members/Title",
          "Manager/EMail",
          "Manager/Title",
          "DeputyManager/EMail",
          "DeputyManager/Title",
          "Collaborators/EMail",
          "Collaborators/Title",
        ],
        expand: ["ParentDepartment", "Members", "Manager", "DeputyManager", "Collaborators"],
      });
      this.deptCache = items as IDepartmentSPItem[];

      // ── DEBUG: inspect raw department data ──
      const buDepts = this.deptCache.filter((d) => d.Code?.startsWith("BU"));
      logger.table({
        label: "[DEBUG] getAllDepartments",
        totalDepts: this.deptCache.length,
        allCodes: this.deptCache.map((d) => d.Code),
        buDeptDetails: buDepts.map((d) => ({
          code: d.Code,
          title: d.Title,
          members: d.Members?.results?.map((m) => m.EMail) ?? [],
          collaborators: d.Collaborators?.results?.map((c) => c.EMail) ?? [],
          manager: d.Manager?.results?.map((m) => m.EMail) ?? [],
          deputyManager: d.DeputyManager?.results?.map((m) => m.EMail) ?? [],
        })),
      });

      return this.deptCache;
    } catch (err) {
      logger.error("getAllDepartments error:", err);
      return [];
    }
  }

  public async getAllEmployeeNames(): Promise<Record<string, string>> {
    try {
      const items = await this.getAllItems<any>(this.empListTitle, {
        select: ["Title", "AccountEmail"],
      });
      const map: Record<string, string> = {};
      for (const item of items) {
        const email = item.AccountEmail || item.Email;
        if (email && item.Title) {
          map[email.toLowerCase()] = item.Title;
        }
      }
      return map;
    } catch (err) {
      logger.error("Error fetching all employee names:", err);
      return {};
    }
  }

  public async getEmployeeProfile(
    email: string,
  ): Promise<IEmployeeProfile | null> {
    if (!email) return null;
    try {
      const allDepts = await this.getAllDepartments();
      const employees = await this.getAllItems<any>(this.empListTitle, {
        filter: `AccountEmail eq '${email}'`,
        select: ["Title", "AccountEmail"],
      });

      const employee = employees[0];
      const displayName = employee?.Title || email.split("@")[0];

      const profile: IEmployeeProfile = {
        name: displayName,
        email,
      };

      const normalizedEmail = email.toLowerCase();
      const userDept = allDepts.find(
        (d) =>
          hasEmail(d.Manager, normalizedEmail) ||
          hasEmail(d.DeputyManager, normalizedEmail) ||
          hasEmail(d.Members, normalizedEmail) ||
          hasEmail(d.Collaborators, normalizedEmail),
      );

      if (userDept) {
        profile.deptCode = userDept.Code;
        if (userDept.ParentDepartment?.Id) {
          const parent = allDepts.find(
            (d) => d.Id === userDept.ParentDepartment?.Id,
          );
          if (parent) {
            profile.deptLevel1 = parent.Title;
            profile.deptLevel2 = userDept.Title;
          } else {
            profile.deptLevel1 = userDept.Title;
          }
        } else {
          profile.deptLevel1 = userDept.Title;
        }
      }

      return profile;
    } catch (err) {
      logger.error("getEmployeeProfile error:", err);
      return null;
    }
  }

  public async resolveNamesByEmail(
    emails: Set<string>,
  ): Promise<Record<string, string>> {
    if (emails.size === 0) return {};
    try {
      const emailList = Array.from(emails);
      const filter = emailList
        .map((e) => `AccountEmail eq '${e}'`)
        .join(" or ");
      const items = await this.getAllItems<any>(this.empListTitle, {
        filter,
        select: ["AccountEmail", "Title"],
      });
      const map: Record<string, string> = {};
      for (const item of items) {
        if (item.AccountEmail && item.Title) {
          map[item.AccountEmail.toLowerCase()] = item.Title;
        }
      }
      return map;
    } catch (err) {
      logger.error("resolveNamesByEmail error:", err);
      return {};
    }
  }
}
