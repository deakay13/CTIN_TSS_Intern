import type { WebPartContext } from '@microsoft/sp-webpart-base';

import { ENV_TSS_TARGET_SITE_URL } from '@config/EnvConfig';
import ListRepository from '@core/repositories/ListRepository';

import type { EffectiveDataScopeExpression } from '../domain/models';
import type { IDataScopePreviewTicket } from '../domain/evaluators/TicketDataScopeFilterEngine';
import {
  DATA_SCOPE_PREVIEW_FIELDS,
  DATA_SCOPE_PREVIEW_LISTS,
  DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES,
  DATA_SCOPE_PREVIEW_PAGE_SIZE,
} from '../config/dataScopePreviewSharePointSchema';
import type {
  IDataScopePreviewDataSource,
  IDataScopePreviewLoadRequest,
  IDataScopePreviewPage,
} from '../services/IDataScopePreviewDataSource';
import {
  DataScopePreviewQueryBuilder,
  escapeDataScopePreviewODataLiteral,
  type IDataScopePreviewResolvedScope,
} from './DataScopePreviewQueryBuilder';

interface ILookupRow { readonly Id?: unknown; }
interface IParticipantRow { readonly TicketId?: { readonly Id?: unknown }; }
interface ICustomerRow {
  readonly Id?: unknown;
  readonly CustomerCode?: unknown;
  readonly Region?: unknown;
}

const TICKET_SELECT = [
  'Id', 'TicketCode',
  'CustomerId/Id',
  'ProjectId/Id', 'ProjectId/ProjectCode',
  'AssignedTeamId/Id', 'AssignedTeamId/TeamCode',
  'Author/Id', 'Author/EMail',
  'PrimaryAssignee/Id', 'PrimaryAssignee/EMail',
];
const TICKET_EXPAND = ['CustomerId', 'ProjectId', 'AssignedTeamId', 'Author', 'PrimaryAssignee'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** SharePoint-only data source for the ADM data-scope preview. */
export class SharePointDataScopePreviewRepository
  extends ListRepository
  implements IDataScopePreviewDataSource {
  private readonly queryBuilder = new DataScopePreviewQueryBuilder();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async loadPage(request: IDataScopePreviewLoadRequest): Promise<IDataScopePreviewPage> {
    try {
      this.assertRequest(request);
      const email = request.testUserEmail.trim().toLowerCase();
      const participantTicketIds = request.effectiveScope.dynamicScopes.includes('Participating')
        ? await this.loadParticipantTicketIds(email, request.signal)
        : [];

      const resolvedScope = await this.resolveScope(request.effectiveScope, participantTicketIds, request.signal);
      const filterClause = this.queryBuilder.ticket(request.effectiveScope, email, resolvedScope);

      console.log(
        '[DATA_SCOPE_PREVIEW_DEBUG] SharePointDataScopePreviewRepository.loadPage START:',
        JSON.stringify(
          {
            email,
            effectiveScope: request.effectiveScope,
            resolvedScope,
            generatedODataFilter: filterClause,
          },
          null,
          2
        )
      );

      const page = request.continuationToken
        ? await this.getItemsByUrl<Record<string, unknown>>(request.continuationToken, request.signal)
        : await this.getItems<Record<string, unknown>>(
          DATA_SCOPE_PREVIEW_LISTS.tickets,
          {
            select: TICKET_SELECT,
            expand: TICKET_EXPAND,
            filter: filterClause,
            orderBy: [{ field: 'Id', ascending: false }],
            top: DATA_SCOPE_PREVIEW_PAGE_SIZE,
          },
          request.signal,
        );

      const customersById = await this.loadCustomersForTickets(page.items, request.signal);
      const participantSet = new Set(participantTicketIds);
      const mappedTickets = page.items.map((row) => this.mapTicket(row, email, participantSet, customersById));

      console.log(
        '[DATA_SCOPE_PREVIEW_DEBUG] SharePointDataScopePreviewRepository.loadPage SUCCESS:',
        JSON.stringify(
          {
            count: mappedTickets.length,
            nextLink: page.nextLink,
          },
          null,
          2
        )
      );

      return {
        tickets: mappedTickets,
        continuationToken: page.nextLink,
      };
    } catch (error) {
      console.error(
        '[DATA_SCOPE_PREVIEW_DEBUG] SharePointDataScopePreviewRepository.loadPage EXCEPTION:',
        JSON.stringify(
          {
            errorMessage: error instanceof Error ? error.message : String(error),
            errorStack: error instanceof Error ? error.stack : undefined,
            request: {
              testUserEmail: request.testUserEmail,
              effectiveScope: request.effectiveScope,
            },
          },
          null,
          2
        ),
        error
      );
      throw error;
    }
  }

  private async resolveScope(
    scope: EffectiveDataScopeExpression,
    participantTicketIds: readonly number[],
    signal?: AbortSignal,
  ): Promise<IDataScopePreviewResolvedScope> {
    if (scope.all || scope.isSystemAdmin) {
      return { customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] };
    }
    const regionKeys = this.expandRegionKeys(scope.keyedScopes.Region || []);
    const [customerIds, regionCustomerIds, projectIds, teamIds] = await Promise.all([
      this.resolveLookupIds(DATA_SCOPE_PREVIEW_LISTS.customers, DATA_SCOPE_PREVIEW_FIELDS.customer.code, scope.keyedScopes.Customer || [], signal),
      this.resolveLookupIds(DATA_SCOPE_PREVIEW_LISTS.customers, DATA_SCOPE_PREVIEW_FIELDS.customer.region, regionKeys, signal),
      this.resolveLookupIds(DATA_SCOPE_PREVIEW_LISTS.projects, DATA_SCOPE_PREVIEW_FIELDS.project.code, scope.keyedScopes.Project || [], signal),
      this.resolveLookupIds(DATA_SCOPE_PREVIEW_LISTS.supportTeams, DATA_SCOPE_PREVIEW_FIELDS.team.code, scope.keyedScopes.Team || [], signal),
    ]);

    const result = {
      customerIds: this.uniqueIds(customerIds.concat(regionCustomerIds)),
      projectIds,
      teamIds,
      participantTicketIds: this.uniqueIds(participantTicketIds),
    };

    console.log(
      '[DATA_SCOPE_PREVIEW_DEBUG] SharePointDataScopePreviewRepository.resolveScope RESULT:',
      JSON.stringify(
        {
          keyedScopes: scope.keyedScopes,
          customerIds,
          regionCustomerIds,
          projectIds,
          teamIds,
          participantTicketIds,
          resolvedResult: result,
        },
        null,
        2
      )
    );

    return result;
  }

  private async resolveLookupIds(
    listTitle: string,
    field: string,
    values: readonly string[],
    signal?: AbortSignal,
  ): Promise<number[]> {
    if (values.length === 0) return [];
    const filter = this.queryBuilder.lookup(field, values);
    let page = await this.getItems<ILookupRow>(listTitle, {
      select: ['Id'], filter, orderBy: [{ field: 'Id', ascending: true }], top: DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES,
    }, signal);
    const ids: number[] = [];
    const visited = new Set<string>();
    while (true) {
      page.items.forEach((row) => ids.push(this.requiredId(row.Id, `${listTitle}.Id`)));
      if (ids.length > DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES) throw new Error('DATA_SCOPE_PREVIEW_FILTER_LIMIT');
      if (!page.nextLink) break;
      if (visited.has(page.nextLink)) throw new Error('DATA_SCOPE_PREVIEW_CONTINUATION_INVALID');
      visited.add(page.nextLink);
      page = await this.getItemsByUrl<ILookupRow>(page.nextLink, signal);
    }
    return this.uniqueIds(ids);
  }

  private async loadParticipantTicketIds(email: string, signal?: AbortSignal): Promise<number[]> {
    const participant = DATA_SCOPE_PREVIEW_FIELDS.participant;
    let page = await this.getItems<IParticipantRow>(DATA_SCOPE_PREVIEW_LISTS.ticketParticipants, {
      select: [`${participant.ticket}/Id`],
      expand: [participant.ticket],
      filter: `${participant.key} eq '${escapeDataScopePreviewODataLiteral(email)}' and ${participant.isActive} eq 1`,
      orderBy: [{ field: 'Id', ascending: true }],
      top: DATA_SCOPE_PREVIEW_PAGE_SIZE,
    }, signal);
    const ids: number[] = [];
    const visited = new Set<string>();
    while (true) {
      page.items.forEach((row) => ids.push(this.requiredId(row.TicketId?.Id, 'TSS_TicketParticipants.TicketId')));
      if (this.uniqueIds(ids).length > DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES) {
        throw new Error('DATA_SCOPE_PREVIEW_PARTICIPANT_LIMIT');
      }
      if (!page.nextLink) break;
      if (visited.has(page.nextLink)) throw new Error('DATA_SCOPE_PREVIEW_CONTINUATION_INVALID');
      visited.add(page.nextLink);
      page = await this.getItemsByUrl<IParticipantRow>(page.nextLink, signal);
    }
    return this.uniqueIds(ids);
  }

  /**
   * CustomerId only exposes its configured lookup value from TSS_Tickets.
   * Region is therefore loaded directly from TSS_Customers in one bounded query.
   */
  private async loadCustomersForTickets(
    tickets: readonly Record<string, unknown>[],
    signal?: AbortSignal,
  ): Promise<Map<number, ICustomerRow>> {
    const customerIds = this.uniqueIds(tickets.map((ticket) => {
      const customer = this.requiredRecord(ticket.CustomerId, 'TSS_Tickets.CustomerId');
      return this.requiredId(customer.Id, 'TSS_Tickets.CustomerId.Id');
    }));
    if (customerIds.length === 0) return new Map();
    const filter = customerIds.length === 1
      ? `Id eq ${customerIds[0]}`
      : `(${customerIds.map((id) => `Id eq ${id}`).join(' or ')})`;
    let page = await this.getItems<ICustomerRow>(DATA_SCOPE_PREVIEW_LISTS.customers, {
      select: ['Id', DATA_SCOPE_PREVIEW_FIELDS.customer.code, DATA_SCOPE_PREVIEW_FIELDS.customer.region],
      filter,
      orderBy: [{ field: 'Id', ascending: true }],
      top: DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES,
    }, signal);
    const customers = new Map<number, ICustomerRow>();
    const visited = new Set<string>();
    while (true) {
      page.items.forEach((customer) => {
        const id = this.requiredId(customer.Id, 'TSS_Customers.Id');
        customers.set(id, customer);
      });
      if (customers.size > DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES) {
        throw new Error('DATA_SCOPE_PREVIEW_FILTER_LIMIT');
      }
      if (!page.nextLink) break;
      if (visited.has(page.nextLink)) throw new Error('DATA_SCOPE_PREVIEW_CONTINUATION_INVALID');
      visited.add(page.nextLink);
      page = await this.getItemsByUrl<ICustomerRow>(page.nextLink, signal);
    }
    return customers;
  }

  private mapTicket(
    row: Record<string, unknown>,
    testUserEmail: string,
    participantTicketIds: ReadonlySet<number>,
    customersById: ReadonlyMap<number, ICustomerRow>,
  ): IDataScopePreviewTicket {
    const id = this.requiredId(row.Id, 'TSS_Tickets.Id');
    const customer = this.requiredRecord(row.CustomerId, 'TSS_Tickets.CustomerId');
    const project = this.requiredRecord(row.ProjectId, 'TSS_Tickets.ProjectId');
    const author = this.requiredRecord(row.Author, 'TSS_Tickets.Author');
    const customerId = this.requiredId(customer.Id, 'TSS_Tickets.CustomerId.Id');
    const customerDetail = customersById.get(customerId);
    if (!customerDetail) throw new Error('TSS_Customers row is missing.');
    const team = this.optionalRecord(row.AssignedTeamId, 'TSS_Tickets.AssignedTeamId');
    const assignee = this.optionalRecord(row.PrimaryAssignee, 'TSS_Tickets.PrimaryAssignee');
    const mapped = {
      id,
      ticketNumber: this.requiredText(row.TicketCode, 'TSS_Tickets.TicketCode'),
      customerKey: this.requiredText(customerDetail.CustomerCode, 'TSS_Customers.CustomerCode'),
      regionKey: this.requiredText(customerDetail.Region, 'TSS_Customers.Region'),
      projectKey: this.requiredText(project.ProjectCode, 'TSS_Tickets.ProjectId.ProjectCode'),
      assignedTeamKey: team ? this.requiredText(team.TeamCode, 'TSS_Tickets.AssignedTeamId.TeamCode') : undefined,
      createdByEmail: this.requiredEmail(author.EMail, 'TSS_Tickets.Author.EMail'),
      primaryAssigneeEmail: assignee ? this.requiredEmail(assignee.EMail, 'TSS_Tickets.PrimaryAssignee.EMail') : undefined,
      participantEmails: participantTicketIds.has(id) ? [testUserEmail] : [],
    };

    console.log(
      '[DATA_SCOPE_PREVIEW_DEBUG] SharePointDataScopePreviewRepository.mapTicket:',
      JSON.stringify(
        {
          id,
          ticketCode: row.TicketCode,
          rawAuthor: row.Author,
          authorEMail: author?.EMail,
          rawPrimaryAssignee: row.PrimaryAssignee,
          assigneeEMail: assignee?.EMail,
          projectCode: project?.ProjectCode,
          mappedTicket: mapped,
        },
        null,
        2
      )
    );

    return mapped;
  }

  private assertRequest(request: IDataScopePreviewLoadRequest): void {
    const requiresEmail = Boolean(request?.effectiveScope?.dynamicScopes?.length);
    if (
      !request ||
      !request.effectiveScope ||
      (requiresEmail && !EMAIL_PATTERN.test(request.testUserEmail.trim()))
    ) {
      throw new Error('DATA_SCOPE_PREVIEW_INVALID_REQUEST');
    }
    if (request.effectiveScope.issues.length > 0) throw new Error('DATA_SCOPE_PREVIEW_SCOPE_INVALID');
  }

  private uniqueIds(ids: readonly number[]): number[] {
    const unique = Array.from(new Set(ids)).sort((left, right) => left - right);
    if (unique.length > DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES) throw new Error('DATA_SCOPE_PREVIEW_FILTER_LIMIT');
    return unique;
  }

  private requiredId(value: unknown, field: string): number {
    if (!Number.isInteger(value) || (value as number) <= 0) throw new Error(`${field} is invalid.`);
    return value as number;
  }

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== 'string' || !value.trim()) throw new Error(`${field} is invalid.`);
    return value.trim();
  }

  private requiredEmail(value: unknown, field: string): string {
    const email = this.requiredText(value, field).toLowerCase();
    if (!EMAIL_PATTERN.test(email)) throw new Error(`${field} is invalid.`);
    return email;
  }

  private requiredRecord(value: unknown, field: string): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${field} is invalid.`);
    return value as Record<string, unknown>;
  }

  private optionalRecord(value: unknown, field: string): Record<string, unknown> | undefined {
    if (value === undefined || value === null) return undefined;
    return this.requiredRecord(value, field);
  }

  private expandRegionKeys(keys: readonly string[]): string[] {
    const result: string[] = [];
    keys.forEach((key) => {
      if (typeof key !== 'string' || !key.trim()) return;
      const trimmed = key.trim();
      result.push(trimmed);
      const lower = trimmed.toLowerCase();
      if (lower === 'north' || lower === 'bắc' || lower === 'miền bắc') {
        result.push('North', 'Bắc', 'Miền Bắc');
      } else if (lower === 'central' || lower === 'trung' || lower === 'miền trung') {
        result.push('Central', 'Trung', 'Miền Trung');
      } else if (lower === 'south' || lower === 'nam' || lower === 'miền nam') {
        result.push('South', 'Nam', 'Miền Nam');
      } else if (lower === 'all' || lower === 'national' || lower === 'toàn quốc') {
        result.push('All', 'Toàn quốc');
      }
    });
    return Array.from(new Set(result));
  }
}

export default SharePointDataScopePreviewRepository;
