import { IAuditRepository } from '../IAuditRepository';
import { IAuditVersion } from '../../models/IAuditVersion';

export class MockAuditRepository implements IAuditRepository {
  private mockFixtures: Record<string, IAuditVersion[]> = {
    TSS_SupportTeams: [
      {
        versionLabel: "3.0",
        created: new Date("2026-03-15T10:30:00Z"),
        createdByName: "Nguyen Van A",
        createdByEmail: "anv@ctin.vn",
        fields: {
          Title: "Đội hỗ trợ Hạ tầng",
          Code: "TEAM_INFRA",
          Description: "Cập nhật mô tả đội hỗ trợ hạ tầng",
          Status: "Active",
          LeaderId: "12",
        },
      },
      {
        versionLabel: "2.0",
        created: new Date("2026-02-10T14:15:00Z"),
        createdByName: "Tran Thi B",
        createdByEmail: "bent@ctin.vn",
        fields: {
          Title: "Đội hỗ trợ Hạ tầng",
          Code: "TEAM_INFRA",
          Description: "Đội hỗ trợ hạ tầng mạng và server",
          Status: "Active",
          LeaderId: "5",
        },
      },
      {
        versionLabel: "1.0",
        created: new Date("2026-01-05T09:00:00Z"),
        createdByName: "System Admin",
        createdByEmail: "admin@ctin.vn",
        fields: {
          Title: "Đội Hạ tầng",
          Code: "TEAM_INFRA",
          Description: null,
          Status: "Draft",
          LeaderId: null,
        },
      },
    ],
    TSS_TeamScopes: [
      {
        versionLabel: "3.0",
        created: new Date("2026-03-20T11:00:00Z"),
        createdByName: "Nguyen Van A",
        createdByEmail: "anv@ctin.vn",
        fields: {
          Title: "Phạm vi Khối Kỹ thuật",
          TeamId: "1",
          DepartmentCode: "TECH",
          ScopeType: "Department",
        },
      },
      {
        versionLabel: "2.0",
        created: new Date("2026-02-15T08:30:00Z"),
        createdByName: "Tran Thi B",
        createdByEmail: "bent@ctin.vn",
        fields: {
          Title: "Phạm vi Phòng IT",
          TeamId: "1",
          DepartmentCode: "IT",
          ScopeType: "Department",
        },
      },
      {
        versionLabel: "1.0",
        created: new Date("2026-01-10T10:00:00Z"),
        createdByName: "System Admin",
        createdByEmail: "admin@ctin.vn",
        fields: {
          Title: "Phạm vi mặc định",
          TeamId: "1",
          DepartmentCode: "ALL",
          ScopeType: "Global",
        },
      },
    ],
    TSS_PermissionSets: [
      {
        versionLabel: "3.0",
        created: new Date("2026-03-18T16:20:00Z"),
        createdByName: "Nguyen Van A",
        createdByEmail: "anv@ctin.vn",
        fields: {
          Title: "Bộ quyền Lead",
          SetCode: "PERM_LEAD",
          Permissions: "READ,WRITE,APPROVE,DELETE",
          Description: "Bổ sung quyền DELETE",
        },
      },
      {
        versionLabel: "2.0",
        created: new Date("2026-02-20T13:45:00Z"),
        createdByName: "Tran Thi B",
        createdByEmail: "bent@ctin.vn",
        fields: {
          Title: "Bộ quyền Lead",
          SetCode: "PERM_LEAD",
          Permissions: "READ,WRITE,APPROVE",
          Description: "Bổ sung quyền APPROVE",
        },
      },
      {
        versionLabel: "1.0",
        created: new Date("2026-01-12T09:30:00Z"),
        createdByName: "System Admin",
        createdByEmail: "admin@ctin.vn",
        fields: {
          Title: "Bộ quyền Lead",
          SetCode: "PERM_LEAD",
          Permissions: "READ,WRITE",
          Description: "Khởi tạo bộ quyền",
        },
      },
    ],
    TSS_PermissionAssignments: [
      {
        versionLabel: "3.0",
        created: new Date("2026-03-22T09:10:00Z"),
        createdByName: "Nguyen Van A",
        createdByEmail: "anv@ctin.vn",
        fields: {
          Title: "Gán quyền Lead cho anv",
          AssigneeId: "10",
          PermissionSetId: "3",
          Status: "Active",
          ExpirationDate: "2026-12-31",
        },
      },
      {
        versionLabel: "2.0",
        created: new Date("2026-02-25T15:00:00Z"),
        createdByName: "Tran Thi B",
        createdByEmail: "bent@ctin.vn",
        fields: {
          Title: "Gán quyền Lead cho anv",
          AssigneeId: "10",
          PermissionSetId: "2",
          Status: "Active",
          ExpirationDate: "2026-06-30",
        },
      },
      {
        versionLabel: "1.0",
        created: new Date("2026-01-15T14:00:00Z"),
        createdByName: "System Admin",
        createdByEmail: "admin@ctin.vn",
        fields: {
          Title: "Gán quyền Member cho anv",
          AssigneeId: "10",
          PermissionSetId: "1",
          Status: "Pending",
          ExpirationDate: null,
        },
      },
    ],
  };

  public async getVersions(listName: string, itemId: number): Promise<IAuditVersion[]> {
    if (itemId <= 0) {
      return [];
    }

    const fixtures = this.mockFixtures[listName];
    if (!fixtures) {
      return [];
    }

    return [...fixtures].sort((a, b) => parseFloat(b.versionLabel) - parseFloat(a.versionLabel));
  }
}
