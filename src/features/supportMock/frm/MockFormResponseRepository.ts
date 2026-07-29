import type { IFormResponseRepository } from "@features/dynamicForms/contracts/IFormResponseRepository";
import type { IFormResponse } from "@features/dynamicForms/models/formResponse";
import MockFrmStore, { cloneMockFrmValue } from "./MockFrmStore";

export default class MockFormResponseRepository implements IFormResponseRepository {
  public constructor(private readonly store: MockFrmStore) {}

  public async create(response: IFormResponse): Promise<IFormResponse> {
    const saved = cloneMockFrmValue(response);
    this.store.formResponses.push(saved);
    return cloneMockFrmValue(saved);
  }

  public async listByTicket(ticketId: number): Promise<readonly IFormResponse[]> {
    return cloneMockFrmValue(
      this.store.formResponses.filter((response) => response.ticketId === ticketId),
    );
  }
}
