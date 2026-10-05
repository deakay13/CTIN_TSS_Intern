import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_EMPLOYEES_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
  ENV_TSS_TICKET_SLA_LIST_TITLE,
} from "@config/EnvConfig";

export const REPORT_FILTER_LISTS = {
  customers: ENV_TSS_CUSTOMERS_LIST_TITLE,
  projects: ENV_TSS_PROJECTS_LIST_TITLE,
  supportTeams: ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  teamMembers: ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
  employees: ENV_TSS_EMPLOYEES_LIST_TITLE,
  severity: ENV_TSS_SEVERITY_LIST_TITLE,
  tickets: ENV_TSS_TICKETS_LIST_TITLE,
  ticketSla: ENV_TSS_TICKET_SLA_LIST_TITLE,
} as const;

export const REPORT_FILTER_CUSTOMER_FIELDS = {
  id: "Id",
  code: "CustomerCode",
  name: "CustomerName",
  region: "Region",
  isActive: "IsActive",
} as const;

export const REPORT_FILTER_PROJECT_FIELDS = {
  id: "Id",
  code: "ProjectCode",
  name: "ProjectName",
  customer: "CustomerId",
  serviceStartDate: "ServiceStartDate",
  serviceEndDate: "ServiceEndDate",
} as const;

export const REPORT_FILTER_TEAM_FIELDS = {
  id: "Id",
  code: "TeamCode",
  name: "TeamName",
  isActive: "IsActive",
} as const;

export const REPORT_FILTER_TEAM_MEMBER_FIELDS = {
  id: "Id",
  title: "Title",
  team: "TeamId",
  employee: "EmployeeId",
} as const;

export const REPORT_FILTER_EMPLOYEE_FIELDS = {
  id: "Id",
  title: "Title",
  fullName: "FullName",
  email: "Email",
  isActive: "IsTssActive",
} as const;

export const REPORT_FILTER_SEVERITY_FIELDS = {
  id: "Id",
  code: "SeverityCode",
  level: "Level",
} as const;

export const REPORT_FILTER_TICKET_FIELDS = {
  ticketType: "TicketType",
  status: "Status",
} as const;

export const REPORT_FILTER_TICKET_SLA_FIELDS = {
  slaStatus: "SlaStatus",
} as const;

export const REPORT_FILTER_PAGE_SIZE = 500;
