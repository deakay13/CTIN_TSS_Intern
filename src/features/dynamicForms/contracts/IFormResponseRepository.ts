import type { IFormResponse } from "../models/formResponse";

export interface IFormResponseRepository {
  create(response: IFormResponse): Promise<IFormResponse>;
  listByTicket(
    ticketId: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormResponse[]>;
}
