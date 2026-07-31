import type {
  IFormResponse,
  IFormResponseRepository,
} from "@features/dynamicForms";
import type { MockFrmStore } from "./MockFrmStore";

export default class MockFormResponseRepository
  implements IFormResponseRepository {
  public constructor(private readonly store: MockFrmStore) {}

  public async create(response: IFormResponse): Promise<IFormResponse> {
    return this.store.addResponse(response);
  }

  public async listByTicket(
    ticketId: number,
  ): Promise<readonly IFormResponse[]> {
    return this.store
      .getResponses()
      .filter((response) => response.ticketId === ticketId);
  }
}
