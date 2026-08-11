import type { IFormResponse } from "../../models/formResponse";
import { getTemplateCodeVersionKey } from "../../services/policies/templateVersionPolicy";
import { FORM_RESPONSE_FIELDS } from "../frmSharePointSchema";

export const serializeFormResponse = (response: IFormResponse): Record<string, unknown> => {
  if (!response.templateSnapshot) throw new Error("Thiếu snapshot biểu mẫu khi lưu response.");
  if (response.templateSnapshot.version !== response.version) {
    throw new Error("Phiên bản phát hành trong snapshot không khớp response.");
  }
  const templateCodeVersion = getTemplateCodeVersionKey(response.templateCode, response.version);
  return {
    [FORM_RESPONSE_FIELDS.title]: `Ticket #${response.ticketId} - ${templateCodeVersion}`,
    [`${FORM_RESPONSE_FIELDS.ticketId}Id`]: response.ticketId,
    [FORM_RESPONSE_FIELDS.templateCodeVersion]: templateCodeVersion,
    [FORM_RESPONSE_FIELDS.responseJson]: JSON.stringify({
      schemaVersion: 2,
      template: response.templateSnapshot,
      answers: response.answers,
    }),
    [FORM_RESPONSE_FIELDS.responseSummary]: response.responseSummary,
  };
};
