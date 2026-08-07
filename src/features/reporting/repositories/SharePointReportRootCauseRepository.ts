import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  REPORT_ROOT_CAUSE_FIELDS,
  REPORT_ROOT_CAUSE_LISTS,
  REPORT_ROOT_CAUSE_PAGE_SIZE,
} from "../config/reportRootCauseSharePointSchema";
import type { IReportRootCauseResponse } from "../domain/models/ReportRootCause";
import type { IReportWorkBudgetPort } from "./interfaces/IReportRepository";
import type { IReportRootCauseRepository } from "./interfaces/IReportRootCauseRepository";
import ReportRootCauseQueryBuilder from "./ReportRootCauseQueryBuilder";
import ReportRootCauseSharePointMapper from "./ReportRootCauseSharePointMapper";

const FORM_RESPONSE_SELECT = [
  REPORT_ROOT_CAUSE_FIELDS.id,
  REPORT_ROOT_CAUSE_FIELDS.created,
  `${REPORT_ROOT_CAUSE_FIELDS.ticket}/Id`,
  REPORT_ROOT_CAUSE_FIELDS.responseJson,
];

export class SharePointReportRootCauseRepository
extends ListRepository
implements IReportRootCauseRepository {
  private readonly queryBuilder = new ReportRootCauseQueryBuilder();
  private readonly mapper = new ReportRootCauseSharePointMapper();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async loadByTicketIds(
    ticketIds: readonly number[],
    budget: IReportWorkBudgetPort,
    signal?: AbortSignal,
  ): Promise<readonly IReportRootCauseResponse[]> {
    const results: IReportRootCauseResponse[] = [];
    for (const ids of this.chunks(ticketIds)) {
      const rows = await this.readAllPages(ids, budget, signal);
      rows.forEach((row) => {
        const mapped = this.mapper.map(row);
        if (mapped) results.push(mapped);
      });
    }
    return results;
  }

  private async readAllPages(
    ticketIds: readonly number[],
    budget: IReportWorkBudgetPort,
    signal?: AbortSignal,
  ): Promise<readonly Record<string, unknown>[]> {
    const rows: Record<string, unknown>[] = [];
    const visitedNextLinks = new Set<string>();
    let nextLink: string | undefined;
    do {
      const page = await this.readPage(ticketIds, nextLink, budget, signal);
      rows.push(...page.items);
      if (page.nextLink) {
        if (visitedNextLinks.has(page.nextLink)) {
          throw new Error("REPORT_ROOT_CAUSE_CONTINUATION_REPEATED");
        }
        visitedNextLinks.add(page.nextLink);
      }
      nextLink = page.nextLink;
    } while (nextLink);
    return rows;
  }

  private async readPage(
    ticketIds: readonly number[],
    nextLink: string | undefined,
    budget: IReportWorkBudgetPort,
    signal?: AbortSignal,
  ): Promise<{ readonly items: Record<string, unknown>[]; readonly nextLink?: string }> {
    try {
      budget.assertActive();
      const page = nextLink
        ? await this.getItemsByUrl<Record<string, unknown>>(nextLink, signal)
        : await this.getItems<Record<string, unknown>>(REPORT_ROOT_CAUSE_LISTS.formResponses, {
          select: FORM_RESPONSE_SELECT,
          expand: [REPORT_ROOT_CAUSE_FIELDS.ticket],
          filter: this.queryBuilder.ticketIds(ticketIds),
          orderBy: [
            { field: REPORT_ROOT_CAUSE_FIELDS.created, ascending: true },
            { field: REPORT_ROOT_CAUSE_FIELDS.id, ascending: true },
          ],
          top: REPORT_ROOT_CAUSE_PAGE_SIZE,
        }, signal);
      budget.consumeRelated(page.items.length);
      return page;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      if (error instanceof Error && /REPORT_(RELATED_BUDGET_EXCEEDED|TIMEOUT)/.test(error.message)) {
        throw new Error("REPORT_DETAIL_BUDGET_EXCEEDED");
      }
      throw new Error("REPORT_ROOT_CAUSE_SOURCE_UNAVAILABLE");
    }
  }

  private chunks(ticketIds: readonly number[]): readonly number[][] {
    const normalized = Array.from(new Set(ticketIds));
    normalized.forEach((id) => {
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error("REPORT_ROOT_CAUSE_SOURCE_INVALID");
      }
    });
    normalized.sort((left, right) => left - right);
    const chunks: number[][] = [];
    const MAX_IDS_PER_QUERY = 40;
    for (let index = 0; index < normalized.length; index += MAX_IDS_PER_QUERY) {
      chunks.push(normalized.slice(index, index + MAX_IDS_PER_QUERY));
    }
    return chunks;
  }
}

export default SharePointReportRootCauseRepository;
