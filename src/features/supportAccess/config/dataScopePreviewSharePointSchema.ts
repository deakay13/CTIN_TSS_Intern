import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
} from '@config/EnvConfig';

export const DATA_SCOPE_PREVIEW_LISTS = {
  customers: ENV_TSS_CUSTOMERS_LIST_TITLE,
  projects: ENV_TSS_PROJECTS_LIST_TITLE,
  supportTeams: ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ticketParticipants: ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE,
  tickets: ENV_TSS_TICKETS_LIST_TITLE,
} as const;

export const DATA_SCOPE_PREVIEW_FIELDS = {
  ticket: {
    id: 'Id',
    code: 'TicketCode',
    customer: 'CustomerId',
    project: 'ProjectId',
    assignedTeam: 'AssignedTeamId',
    author: 'Author',
    primaryAssignee: 'PrimaryAssignee',
  },
  customer: { id: 'Id', code: 'CustomerCode', region: 'Region' },
  project: { id: 'Id', code: 'ProjectCode' },
  team: { id: 'Id', code: 'TeamCode' },
  participant: { ticket: 'TicketId', key: 'ParticipantKey', isActive: 'IsActive' },
} as const;

export const DATA_SCOPE_PREVIEW_PAGE_SIZE = 50;
export const DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES = 100;
