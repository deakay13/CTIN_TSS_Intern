import type DepartmentRepository from "../repositories/DepartmentRepository";
import type { IDepartmentSPItem } from "../repositories/DepartmentRepository";
import {
  UserRole,
  TGD_CODE,
  BKD_CODE,
  isBUDeptCode,
  isEmailExcludedDept,
  classifyBodBranch,
} from "../config/constants";
import { createLogger } from "@core/helper";

const logger = createLogger("DepartmentService");

// ── Interfaces ─────────────────────────────────────────────────────────────────

export interface IApproverInfo {
  name: string;
  email: string;
}

export interface IApproverLists {
  step2: IApproverInfo[];
  step3: IApproverInfo[];
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function extractPeopleArray(
  field: { results?: { EMail: string; Title?: string }[] } | undefined,
): { EMail: string; Title?: string }[] {
  if (!field) return [];
  if (Array.isArray(field.results)) return field.results;
  if (Array.isArray(field)) return field;
  return [];
}

function hasEmail(
  field: { results?: { EMail: string; Title?: string }[] } | undefined,
  email: string,
): boolean {
  return extractPeopleArray(field).some(
    (u) => u.EMail?.toLowerCase() === email,
  );
}

// ── Service ────────────────────────────────────────────────────────────────────

export default class DepartmentService {
  constructor(private readonly repo: DepartmentRepository) {}

  // ── Public API ─────────────────────────────────────────────────────────────

  public async getUserRole(email: string): Promise<string | null> {
    if (!email) return null;
    const normalizedEmail = email.toLowerCase();

    // Viewer check TRƯỚC — ưu tiên cao nhất
    const viewerEmails = await this.repo.getViewerEmails();
    if (viewerEmails.includes(normalizedEmail)) {
      return UserRole.Viewer;
    }

    const allDepts = await this.repo.getAllDepartments();

    // Collaborator check TRƯỚC (sau Viewer) — bypass TGD/PTGD/LeaderBU
    const isCollaborator = allDepts.some(
      (dept) =>
        isBUDeptCode(dept.Code) &&
        hasEmail(dept.Collaborators, normalizedEmail),
    );
    if (isCollaborator) {
      return UserRole.AM;
    }

    const tgdDept = allDepts.find((d) => d.Code === TGD_CODE);
    if (tgdDept) {
      if (hasEmail(tgdDept.Manager, normalizedEmail)) return UserRole.TGD;
      if (hasEmail(tgdDept.DeputyManager, normalizedEmail))
        return UserRole.PTGD;
    }

    const isLeader = allDepts.some(
      (dept) =>
        isBUDeptCode(dept.Code) &&
        (hasEmail(dept.Manager, normalizedEmail) ||
          hasEmail(dept.DeputyManager, normalizedEmail)),
    );
    if (isLeader) return UserRole.LeaderBU;

    const isMember = allDepts.some(
      (dept) =>
        isBUDeptCode(dept.Code) &&
        dept.Code !== BKD_CODE && // Exclude BKD members
        hasEmail(dept.Members, normalizedEmail),
    );
    if (isMember) return UserRole.AM;

    return null;
  }

  public async isUserAlsoLeaderBU(email: string): Promise<boolean> {
    if (!email) return false;
    const allDepts = await this.repo.getAllDepartments();
    const normalizedEmail = email.toLowerCase();
    return allDepts.some(
      (dept) =>
        isBUDeptCode(dept.Code) &&
        (hasEmail(dept.Manager, normalizedEmail) ||
          hasEmail(dept.DeputyManager, normalizedEmail)),
    );
  }

  public async getUserDepartmentCodes(email: string): Promise<string[]> {
    if (!email) return [];
    const allDepts = await this.repo.getAllDepartments();
    const normalizedEmail = email.toLowerCase();

    const managedDepts = allDepts.filter(
      (dept) =>
        hasEmail(dept.Manager, normalizedEmail) ||
        hasEmail(dept.DeputyManager, normalizedEmail) ||
        hasEmail(dept.Members, normalizedEmail) ||
        hasEmail(dept.Collaborators, normalizedEmail), // Include collaborators
    );

    if (managedDepts.length === 0) return [];

    const allCodes = new Set<string>();
    for (const dept of managedDepts) {
      this.collectChildCodes(dept.Id, allDepts, allCodes);
    }
    return Array.from(allCodes);
  }

  public async getPotentialApprovers(
    buCode: string,
    budget?: number | string,
  ): Promise<IApproverLists> {
    const allDepts = await this.repo.getAllDepartments();
    const normalizedBU = buCode?.trim().toLowerCase();
    const result: IApproverLists = { step2: [], step3: [] };

    const buDept = normalizedBU
      ? allDepts.find(
          (d) =>
            (d.Code && d.Code.trim().toLowerCase() === normalizedBU) ||
            (d.Title && d.Title.trim().toLowerCase() === normalizedBU),
        )
      : null;

    const tgdDept = allDepts.find(
      (d) => d.Code === TGD_CODE || d.Title === "Ban Tổng Giám đốc",
    );

    const emailsToLookup = new Set<string>();
    if (buDept) {
      for (const m of extractPeopleArray(buDept.Manager))
        if (m.EMail) emailsToLookup.add(m.EMail.toLowerCase());
      for (const m of extractPeopleArray(buDept.DeputyManager))
        if (m.EMail) emailsToLookup.add(m.EMail.toLowerCase());
    }
    if (tgdDept) {
      for (const m of extractPeopleArray(tgdDept.Manager))
        if (m.EMail) emailsToLookup.add(m.EMail.toLowerCase());
      for (const m of extractPeopleArray(tgdDept.DeputyManager))
        if (m.EMail) emailsToLookup.add(m.EMail.toLowerCase());
    }

    const nameMap = await this.repo.resolveNamesByEmail(emailsToLookup);

    const isExcluded = isEmailExcludedDept(buDept?.Code);
    if (buDept && !isExcluded) {
      const added = new Set<string>();
      const addApprover = (m: { EMail: string; Title?: string }): void => {
        if (!m.EMail) return;
        const email = m.EMail.toLowerCase();
        if (added.has(email)) return;
        added.add(email);
        result.step2.push({
          name: nameMap[email] || m.Title || m.EMail.split("@")[0],
          email: m.EMail,
        });
      };
      extractPeopleArray(buDept.Manager).forEach(addApprover);
      extractPeopleArray(buDept.DeputyManager).forEach(addApprover);
    }

    if (tgdDept) {
      const branch = classifyBodBranch(budget);
      // Budget > 50B → chỉ lấy Manager (TGĐ) cho step3
      // Budget ≤ 50B hoặc chưa biết → lấy cả Manager + DeputyManager
      const step3Sources =
        branch === "tgd"
          ? [extractPeopleArray(tgdDept.Manager)]
          : [
              extractPeopleArray(tgdDept.Manager),
              extractPeopleArray(tgdDept.DeputyManager),
            ];

      const added = new Set<string>();
      const addApprover = (m: { EMail: string; Title?: string }): void => {
        if (!m.EMail) return;
        const email = m.EMail.toLowerCase();
        if (added.has(email)) return;
        added.add(email);
        result.step3.push({
          name: nameMap[email] || m.Title || m.EMail.split("@")[0],
          email: m.EMail,
        });
      };
      for (const source of step3Sources) {
        source.forEach(addApprover);
      }
    }

    return result;
  }

  public async getBodApprovers(
    budget?: number | string,
  ): Promise<IApproverInfo[]> {
    const allDepts = await this.repo.getAllDepartments();
    const tgdDept = allDepts.find(
      (d) => d.Code === TGD_CODE || d.Title === "Ban Tổng Giám đốc",
    );
    if (!tgdDept) return [];

    const branch = classifyBodBranch(budget);
    // const PTGD_SOLE_RECIPIENT = "thanhle@ctin.vn";
    const PTGD_SOLE_RECIPIENT = "minhnv@ctin.vn";
    const rawUsers =
      branch === "ptgd"
        ? extractPeopleArray(tgdDept.DeputyManager).filter(
            (u) => u.EMail?.toLowerCase() === PTGD_SOLE_RECIPIENT,
          )
        : extractPeopleArray(tgdDept.Manager);

    if (rawUsers.length === 0) return [];

    const emailsToLookup = new Set<string>();
    rawUsers.forEach((u) => {
      if (u.EMail) emailsToLookup.add(u.EMail.toLowerCase());
    });

    const nameMap = await this.repo.resolveNamesByEmail(emailsToLookup);
    const result: IApproverInfo[] = [];
    const added = new Set<string>();

    for (const u of rawUsers) {
      if (!u.EMail) continue;
      const email = u.EMail.toLowerCase();
      if (added.has(email)) continue;
      added.add(email);
      result.push({
        name: nameMap[email] || u.Title || u.EMail.split("@")[0],
        email: u.EMail,
      });
    }
    return result;
  }

  public async isUserInBodGroup(
    email: string,
    budget?: number | string,
  ): Promise<boolean> {
    try {
      const normalizedEmail = email.toLowerCase();
      const allDepts = await this.repo.getAllDepartments();
      const tgdDept = allDepts.find(
        (d) => d.Code === TGD_CODE || d.Title === "Ban Tổng Giám đốc",
      );
      if (tgdDept && hasEmail(tgdDept.Manager, normalizedEmail)) return true;

      const approvers = await this.getBodApprovers(budget);
      return approvers.some(
        (a) => a.email.toLowerCase() === normalizedEmail,
      );
    } catch (err) {
      logger.error("isUserInBodGroup error:", err);
      return false;
    }
  }

  public async getLeadershipPeerRecipients(
    actorRole: string,
    actorEmail: string,
  ): Promise<IApproverInfo[]> {
    const allDepts = await this.repo.getAllDepartments();
    const tgdDept = allDepts.find(
      (d) => d.Code === TGD_CODE || d.Title === "Ban Tổng Giám đốc",
    );
    if (!tgdDept) return [];

    const normalizedActorEmail = actorEmail.toLowerCase();
    let rawUsers: { EMail: string; Title?: string }[] = [];

    // const PTGD_SOLE_RECIPIENT = "thanhle@ctin.vn";
    const PTGD_SOLE_RECIPIENT = "minhnv@ctin.vn";
    if (actorRole === UserRole.TGD) {
      rawUsers = extractPeopleArray(tgdDept.DeputyManager).filter(
        (u) => u.EMail?.toLowerCase() === PTGD_SOLE_RECIPIENT,
      );
    } else if (actorRole === UserRole.PTGD) {
      rawUsers = extractPeopleArray(tgdDept.Manager);
    } else {
      return [];
    }

    const emailsToLookup = new Set<string>();
    rawUsers.forEach((u) => {
      if (u.EMail) emailsToLookup.add(u.EMail.toLowerCase());
    });
    emailsToLookup.delete(normalizedActorEmail);

    if (emailsToLookup.size === 0) return [];

    const nameMap = await this.repo.resolveNamesByEmail(emailsToLookup);
    const result: IApproverInfo[] = [];
    const added = new Set<string>();

    for (const u of rawUsers) {
      if (!u.EMail) continue;
      const email = u.EMail.toLowerCase();
      if (added.has(email) || email === normalizedActorEmail) continue;
      added.add(email);
      result.push({
        name: nameMap[email] || u.Title || u.EMail.split("@")[0],
        email: u.EMail,
      });
    }
    return result;
  }

  public async getBUMembers(): Promise<
    { email: string; displayName: string; buCode: string }[]
  > {
    const allDepts = await this.repo.getAllDepartments();
    const result: { email: string; displayName: string; buCode: string }[] = [];
    const seen = new Set<string>();

    for (const dept of allDepts) {
      if (!isBUDeptCode(dept.Code)) continue;

      // Include Members
      const members = extractPeopleArray(dept.Members);
      for (const member of members) {
        const email = member.EMail?.toLowerCase();
        if (!email || seen.has(email)) continue;
        seen.add(email);
        result.push({
          email,
          displayName: member.Title || email,
          buCode: dept.Code,
        });
      }

      // Include Collaborators
      const collaborators = extractPeopleArray(dept.Collaborators);
      for (const collaborator of collaborators) {
        const email = collaborator.EMail?.toLowerCase();
        if (!email || seen.has(email)) continue;
        seen.add(email);
        result.push({
          email,
          displayName: collaborator.Title || email,
          buCode: dept.Code,
        });
      }
    }

    return result.sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  // ── Private ────────────────────────────────────────────────────────────────

  private collectChildCodes(
    parentId: number,
    allDepts: IDepartmentSPItem[],
    result: Set<string>,
  ): void {
    const dept = allDepts.find((d) => d.Id === parentId);
    if (!dept || !dept.Code) return;

    result.add(dept.Code);

    const children = allDepts.filter(
      (d) => d.ParentDepartment?.Id === parentId,
    );
    for (const child of children) {
      this.collectChildCodes(child.Id, allDepts, result);
    }
  }
}
