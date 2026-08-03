import type {
  IFormResponse,
  IFormResponseRepository,
} from "@features/dynamicForms";

const clone = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value)) as T;

export default class InMemoryFormResponseRepository
implements IFormResponseRepository {
  private readonly responses: IFormResponse[] = [];

  public async create(response: IFormResponse): Promise<IFormResponse> {
    const saved = clone(response);
    this.responses.push(saved);
    return clone(saved);
  }

  public async listByTicket(
    ticketId: number,
  ): Promise<readonly IFormResponse[]> {
    return clone(
      this.responses.filter((response) => response.ticketId === ticketId),
    );
  }
}

