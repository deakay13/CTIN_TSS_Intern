import { ENV_TSS_FORM_RESPONSES_LIST_TITLE } from "@config/EnvConfig";

export const REPORT_ROOT_CAUSE_LISTS = {
  formResponses: ENV_TSS_FORM_RESPONSES_LIST_TITLE,
} as const;

export const REPORT_ROOT_CAUSE_FIELDS = {
  id: "Id",
  created: "Created",
  ticket: "TicketId",
  responseJson: "ResponseJson",
} as const;

export const REPORT_ROOT_CAUSE_CATEGORY_FIELD_CODE = "RootCauseCategory";
export const REPORT_ROOT_CAUSE_PAGE_SIZE = 200;
