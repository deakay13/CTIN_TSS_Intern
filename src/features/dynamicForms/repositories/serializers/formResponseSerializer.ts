import type { IFormResponse } from "../../models/formResponse";
import { FORM_RESPONSE_FIELDS } from "../frmSharePointSchema";

export const serializeFormResponse = (
  response: IFormResponse,
): Record<string, unknown> => ({
  [`${FORM_RESPONSE_FIELDS.ticketId}Id`]: response.ticketId,
  [FORM_RESPONSE_FIELDS.templateCodeVersion]:
    `${response.templateCode.trim().toUpperCase()}::${response.version}`,
  [FORM_RESPONSE_FIELDS.responseJson]: JSON.stringify(response.answers),
  [FORM_RESPONSE_FIELDS.responseSummary]: response.responseSummary,
});

