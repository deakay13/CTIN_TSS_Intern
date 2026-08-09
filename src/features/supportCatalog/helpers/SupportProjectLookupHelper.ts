import type ListRepository from "@core/repositories/ListRepository";
import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
} from "@config/EnvConfig";

export class SupportProjectLookupHelper {
  public static async resolveCustomerId(repo: ListRepository, customerNameOrCode: string): Promise<number | undefined> {
    if (!customerNameOrCode) return undefined;
    const num = Number(customerNameOrCode);
    if (!isNaN(num) && num > 0) return num;

    try {
      const customers = await repo.getAllItems<any>(ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers", {
        select: ["Id", "CustomerCode", "CustomerName", "Title"],
      });
      if (!customers || customers.length === 0) return undefined;

      const target = customerNameOrCode.trim().toLowerCase();
      // 1. Exact match
      let match = customers.find(
        (c) =>
          (c.CustomerCode && String(c.CustomerCode).trim().toLowerCase() === target) ||
          (c.CustomerName && String(c.CustomerName).trim().toLowerCase() === target) ||
          (c.Title && String(c.Title).trim().toLowerCase() === target)
      );
      // 2. Substring/Partial match
      if (!match) {
        match = customers.find(
          (c) =>
            (c.CustomerCode && String(c.CustomerCode).trim().toLowerCase().includes(target)) ||
            (c.CustomerName && String(c.CustomerName).trim().toLowerCase().includes(target)) ||
            (c.Title && String(c.Title).trim().toLowerCase().includes(target)) ||
            target.includes(String(c.CustomerName || "").trim().toLowerCase()) ||
            target.includes(String(c.CustomerCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : customers[0].Id;
    } catch {
      // ignore
    }
    return undefined;
  }

  public static async resolveSlaId(repo: ListRepository, slaCodeOrTitle: string): Promise<number | undefined> {
    if (!slaCodeOrTitle) return undefined;
    const num = Number(slaCodeOrTitle);
    if (!isNaN(num) && num > 0) return num;

    try {
      const slas = await repo.getAllItems<any>(ENV_TSS_SLA_DEFINITIONS_LIST_TITLE || "TSS_SLADefinitions", {
        select: ["Id", "SlaCode", "Title"],
      });
      if (!slas || slas.length === 0) return undefined;

      const target = slaCodeOrTitle.trim().toLowerCase();
      // 1. Exact match
      let match = slas.find(
        (s) =>
          (s.SlaCode && String(s.SlaCode).trim().toLowerCase() === target) ||
          (s.Title && String(s.Title).trim().toLowerCase() === target)
      );
      // 2. Substring/Partial match
      if (!match) {
        match = slas.find(
          (s) =>
            (s.SlaCode && String(s.SlaCode).trim().toLowerCase().includes(target)) ||
            (s.Title && String(s.Title).trim().toLowerCase().includes(target)) ||
            target.includes(String(s.SlaCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : slas[0].Id;
    } catch {
      // ignore
    }
    return undefined;
  }

  public static async resolveTeamId(repo: ListRepository, teamNameOrCode: string): Promise<number | undefined> {
    if (!teamNameOrCode) return undefined;
    const num = Number(teamNameOrCode);
    if (!isNaN(num) && num > 0) return num;

    try {
      const teams = await repo.getAllItems<any>(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE || "TSS_SupportTeams", {
        select: ["Id", "TeamCode", "TeamName", "Title"],
      });
      if (!teams || teams.length === 0) return undefined;

      const target = teamNameOrCode.trim().toLowerCase();
      // 1. Exact match
      let match = teams.find(
        (t) =>
          (t.TeamName && String(t.TeamName).trim().toLowerCase() === target) ||
          (t.TeamCode && String(t.TeamCode).trim().toLowerCase() === target) ||
          (t.Title && String(t.Title).trim().toLowerCase() === target)
      );
      // 2. Substring/Partial match
      if (!match) {
        match = teams.find(
          (t) =>
            (t.TeamName && String(t.TeamName).trim().toLowerCase().includes(target)) ||
            (t.TeamCode && String(t.TeamCode).trim().toLowerCase().includes(target)) ||
            target.includes(String(t.TeamName || "").trim().toLowerCase()) ||
            target.includes(String(t.TeamCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : teams[0].Id;
    } catch {
      // ignore
    }
    return undefined;
  }
}
