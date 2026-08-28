import type { IEmployeeCapabilitySnapshot } from '../domain/models/EmployeeCapability';
import type { ITeamMember } from '../domain/models/TeamMember';
import type { ITssEmployee } from '../domain/models/TssEmployee';
import type { IEmployeeCapabilityRepository } from '../repositories/IEmployeeCapabilityRepository';
import type { ISupportTeamRepository } from '../repositories/ISupportTeamRepository';
import type { ITssEmployeeRepository } from '../repositories/ITssEmployeeRepository';

export interface ITeamRoutingCapabilitySnapshot {
  readonly members: readonly ITeamMember[];
  readonly employees: readonly ITssEmployee[];
  readonly capabilitySnapshot: IEmployeeCapabilitySnapshot;
}

export interface ITeamRoutingCapabilityGateway {
  getSnapshot(): Promise<ITeamRoutingCapabilitySnapshot>;
}

/** Read-only capability source for routing; it intentionally has no ADM RBAC dependency. */
export class TeamRoutingCapabilityGateway implements ITeamRoutingCapabilityGateway {
  private snapshotPromise?: Promise<ITeamRoutingCapabilitySnapshot>;

  public constructor(
    private readonly teamRepository: ISupportTeamRepository,
    private readonly employeeRepository: ITssEmployeeRepository,
    private readonly capabilityRepository: IEmployeeCapabilityRepository,
  ) {}

  public getSnapshot(): Promise<ITeamRoutingCapabilitySnapshot> {
    if (!this.snapshotPromise) {
      this.snapshotPromise = Promise.all([
        this.teamRepository.getAllMembers(),
        this.employeeRepository.getAll(),
        this.capabilityRepository.getSnapshot(),
      ]).then(([members, employees, capabilitySnapshot]) => ({
        members,
        employees,
        capabilitySnapshot,
      }));
    }
    return this.snapshotPromise;
  }

  public invalidate(): void {
    this.snapshotPromise = undefined;
  }
}
