import type {
  ISlaPolicy,
  ISlaPolicyDefinition,
} from "@features/supportCatalog";
import type { TicketSeverity } from "@features/supportCore";

export type IPublishSlaPolicyInput = ISlaPolicyDefinition;
export type INewSlaPolicyVersion = Omit<ISlaPolicy, "id">;

export interface ISlaPolicyCatalog {
  getAll(): Promise<readonly ISlaPolicy[]>;
  getById(id: number): Promise<ISlaPolicy | undefined>;
  findActiveByProjectAndSeverity(
    supportProjectId: number,
    severity: TicketSeverity,
  ): Promise<ISlaPolicy | undefined>;
  publish(
    policy: INewSlaPolicyVersion,
    replacedPolicyId?: number,
  ): Promise<ISlaPolicy>;
  retire(id: number): Promise<ISlaPolicy>;
}
