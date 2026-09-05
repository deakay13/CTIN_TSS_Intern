import { ISupportTeam, ITeamMember } from '../../domain/models';
import { ISupportTeamRepository } from '../ISupportTeamRepository';
import { TEAM_REGIONS, TEAM_MEMBER_ROLES } from '../../constants';

export class SupportTeamRepositoryMock implements ISupportTeamRepository {
  private _teams: ISupportTeam[] = [
    {
      id: '1',
      teamCode: 'T001',
      teamName: 'Network Support Bắc',
      region: TEAM_REGIONS.NORTH,
      description: 'Đội hỗ trợ kỹ thuật mạng khu vực Miền Bắc',
      status: 'Active',
      createdDate: '2026-01-01T00:00:00Z',
      modifiedDate: '2026-01-01T00:00:00Z',
    },
    {
      id: '2',
      teamCode: 'T002',
      teamName: 'Network Support Trung',
      region: TEAM_REGIONS.CENTRAL,
      description: 'Hỗ trợ kỹ thuật hạ tầng mạng khu vực Miền Trung',
      status: 'Active',
      createdDate: '2026-01-02T00:00:00Z',
      modifiedDate: '2026-01-02T00:00:00Z',
    },
    {
      id: '3',
      teamCode: 'T003',
      teamName: 'Network Support Nam',
      region: TEAM_REGIONS.SOUTH,
      description: 'Chuyên trách hạ tầng mạng và viễn thông khu vực Miền Nam',
      status: 'Active',
      createdDate: '2026-01-03T00:00:00Z',
      modifiedDate: '2026-01-03T00:00:00Z',
    },
    {
      id: '4',
      teamCode: 'T004',
      teamName: 'Core Network',
      region: TEAM_REGIONS.ALL,
      description: 'Đội hạ tầng mạng lõi và định tuyến toàn quốc',
      status: 'Active',
      createdDate: '2026-01-04T00:00:00Z',
      modifiedDate: '2026-01-04T00:00:00Z',
    },
    {
      id: '5',
      teamCode: 'T005',
      teamName: 'Sercurity Network',
      region: TEAM_REGIONS.ALL,
      description: 'Giám sát an ninh mạng, firewall và ứng cứu sự cố bảo mật toàn quốc',
      status: 'Active',
      createdDate: '2026-01-05T00:00:00Z',
      modifiedDate: '2026-01-05T00:00:00Z',
    },
    {
      id: '6',
      teamCode: 'T006',
      teamName: 'Wireless Support',
      region: TEAM_REGIONS.ALL,
      description: 'Chuyên trách vô tuyến và truyền dẫn không dây toàn quốc',
      status: 'Active',
      createdDate: '2026-01-06T00:00:00Z',
      modifiedDate: '2026-01-06T00:00:00Z',
    },
    {
      id: '7',
      teamCode: 'T007',
      teamName: 'Data Center Network',
      region: TEAM_REGIONS.ALL,
      description: 'Vận hành hạ tầng mạng Trung tâm Dữ liệu Toàn quốc',
      status: 'Active',
      createdDate: '2026-01-07T00:00:00Z',
      modifiedDate: '2026-01-07T00:00:00Z',
    },
    {
      id: 'team-net-hn',
      teamCode: 'TEAM_NET_HN',
      teamName: 'Đội Hạ tầng Mạng Hà Nội',
      region: TEAM_REGIONS.NORTH,
      description: 'Đội hỗ trợ hạ tầng mạng khu vực Hà Nội',
      status: 'Active',
      createdDate: '2026-01-08T00:00:00Z',
      modifiedDate: '2026-01-08T00:00:00Z',
    },
    {
      id: 'team-app-hn',
      teamCode: 'TEAM_APP_HN',
      teamName: 'Đội Hỗ trợ Phần mềm Doanh nghiệp',
      region: TEAM_REGIONS.NORTH,
      description: 'Hỗ trợ ứng dụng nội bộ, cổng thông tin và phần mềm tác nghiệp',
      status: 'Active',
      createdDate: '2026-01-20T00:00:00Z',
      modifiedDate: '2026-01-20T00:00:00Z',
    },
    {
      id: 'team-erp-hcm',
      teamCode: 'TEAM_ERP_HCM',
      teamName: 'Đội Chuyên gia ERP & CRM',
      region: TEAM_REGIONS.SOUTH,
      description: 'Hỗ trợ vận hành các hệ thống quản trị ERP và dữ liệu khách hàng',
      status: 'Active',
      createdDate: '2026-01-22T00:00:00Z',
      modifiedDate: '2026-01-22T00:00:00Z',
    },
    {
      id: 'team-desk-hn',
      teamCode: 'TEAM_DESK_HN',
      teamName: 'Đội IT Helpdesk Hà Nội',
      region: TEAM_REGIONS.NORTH,
      description: 'Hỗ trợ kỹ thuật người dùng cuối (End-user) khu vực Hà Nội',
      status: 'Active',
      createdDate: '2026-01-25T00:00:00Z',
      modifiedDate: '2026-01-25T00:00:00Z',
    },
    {
      id: 'team-desk-hcm',
      teamCode: 'TEAM_DESK_HCM',
      teamName: 'Đội IT Helpdesk TP.HCM',
      region: TEAM_REGIONS.SOUTH,
      description: 'Hỗ trợ thiết bị máy tính, phần mềm người dùng khu vực TP.HCM',
      status: 'Active',
      createdDate: '2026-01-28T00:00:00Z',
      modifiedDate: '2026-01-28T00:00:00Z',
    },
    {
      id: 'team-desk-dn',
      teamCode: 'TEAM_DESK_DN',
      teamName: 'Đội IT Helpdesk Đà Nẵng',
      region: TEAM_REGIONS.CENTRAL,
      description: 'Xử lý sự cố phần cứng, thiết bị văn phòng khu vực Miền Trung',
      status: 'Active',
      createdDate: '2026-02-01T00:00:00Z',
      modifiedDate: '2026-02-01T00:00:00Z',
    },
    {
      id: 'team-telco-hn',
      teamCode: 'TEAM_TELCO_HN',
      teamName: 'Đội Vô tuyến & Truyền dẫn Miền Bắc',
      region: TEAM_REGIONS.NORTH,
      description: 'Xử lý trạm BTS, thiết bị viba và cáp quang phía Bắc',
      status: 'Active',
      createdDate: '2026-02-03T00:00:00Z',
      modifiedDate: '2026-02-03T00:00:00Z',
    },
    {
      id: 'team-telco-hcm',
      teamCode: 'TEAM_TELCO_HCM',
      teamName: 'Đội Vô tuyến & Truyền dẫn Miền Nam',
      region: TEAM_REGIONS.SOUTH,
      description: 'Bảo dưỡng, vận hành mạng viễn thông khu vực miền Nam',
      status: 'Active',
      createdDate: '2026-02-05T00:00:00Z',
      modifiedDate: '2026-02-05T00:00:00Z',
    },
    {
      id: 'team-telco-dn',
      teamCode: 'TEAM_TELCO_DN',
      teamName: 'Đội Vô tuyến & Truyền dẫn Miền Trung',
      region: TEAM_REGIONS.CENTRAL,
      description: 'Đội ứng cứu sự cố hạ tầng truyền dẫn các tỉnh Miền Trung',
      status: 'Active',
      createdDate: '2026-02-08T00:00:00Z',
      modifiedDate: '2026-02-08T00:00:00Z',
    },
    {
      id: 'team-db-all',
      teamCode: 'TEAM_DB_ALL',
      teamName: 'Đội Quản trị Cơ sở Dữ liệu (DBA)',
      region: TEAM_REGIONS.ALL,
      description: 'Tối ưu hóa, sao lưu và bảo mật dữ liệu hệ thống toàn quốc',
      status: 'Active',
      createdDate: '2026-02-10T00:00:00Z',
      modifiedDate: '2026-02-10T00:00:00Z',
    },
    {
      id: 'team-noc-all',
      teamCode: 'TEAM_NOC_ALL',
      teamName: 'Đội Giám sát Hệ thống 24/7 (NOC)',
      region: TEAM_REGIONS.ALL,
      description: 'Trung tâm trực giám sát cảnh báo hạ tầng 24/7/365',
      status: 'Active',
      createdDate: '2026-02-12T00:00:00Z',
      modifiedDate: '2026-02-12T00:00:00Z',
    },
    {
      id: 'team-proj-hn',
      teamCode: 'TEAM_PROJ_HN',
      teamName: 'Đội Triển khai Dự án Công nghệ',
      region: TEAM_REGIONS.NORTH,
      description: 'Đội hỗ trợ thi công, nghiệm thu các dự án tích hợp hệ thống',
      status: 'Active',
      createdDate: '2026-02-15T00:00:00Z',
      modifiedDate: '2026-02-15T00:00:00Z',
    },
    {
      id: 'team-mobile-all',
      teamCode: 'TEAM_MOBILE_ALL',
      teamName: 'Đội Tối ưu hóa Mạng 4G/5G',
      region: TEAM_REGIONS.ALL,
      description: 'Đo kiểm, đo sóng và đo năng lực mạng di động băng rộng',
      status: 'Active',
      createdDate: '2026-02-18T00:00:00Z',
      modifiedDate: '2026-02-18T00:00:00Z',
    },
    {
      id: 'team-voip-hcm',
      teamCode: 'TEAM_VOIP_HCM',
      teamName: 'Đội Tổng đài & Contact Center',
      region: TEAM_REGIONS.SOUTH,
      description: 'Vận hành hệ thống Call Center và tổng đài IP doanh nghiệp',
      status: 'Active',
      createdDate: '2026-02-20T00:00:00Z',
      modifiedDate: '2026-02-20T00:00:00Z',
    },
    {
      id: 'team-legacy',
      teamCode: 'TEAM_LEGACY',
      teamName: 'Đội Bảo trì Hệ thống Cũ (Legacy)',
      region: TEAM_REGIONS.ALL,
      description: 'Hỗ trợ các hệ thống đã hết vòng đời sản phẩm (Bảo trì dừng mới)',
      status: 'Inactive',
      createdDate: '2025-01-01T00:00:00Z',
      modifiedDate: '2026-01-01T00:00:00Z',
    },
    {
      id: 'team-lab-rd',
      teamCode: 'TEAM_LAB_RD',
      teamName: 'Đội Thử nghiệm Công nghệ Mới (Lab R&D)',
      region: TEAM_REGIONS.NORTH,
      description: 'Đội nghiên cứu giải pháp mới (Đã ngừng hoạt động)',
      status: 'Inactive',
      createdDate: '2025-06-01T00:00:00Z',
      modifiedDate: '2026-03-01T00:00:00Z',
    },
  ];

  private _members: ITeamMember[] = [
    {
      id: 'tm-1',
      teamId: 'team-net-hn',
      employeeId: 'NV002',
      roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER,
      status: 'Active',
      joinedDate: '2026-01-01T00:00:00Z',
    },
    {
      id: 'tm-2',
      teamId: 'team-net-hn',
      employeeId: 'NV003',
      roleInTeam: TEAM_MEMBER_ROLES.MEMBER,
      status: 'Active',
      joinedDate: '2026-01-01T00:00:00Z',
    },
  ];

  public async getAllTeams(): Promise<ISupportTeam[]> {
    return this._teams.map(t => ({ ...t }));
  }

  public async getTeamById(id: string): Promise<ISupportTeam | null> {
    const found = this._teams.find(t => t.id === id);
    return found ? { ...found } : null;
  }

  public async getTeamByCode(teamCode: string): Promise<ISupportTeam | null> {
    const found = this._teams.find(
      t => t.teamCode.toLowerCase() === teamCode.toLowerCase()
    );
    return found ? { ...found } : null;
  }

  public async addTeam(
    team: Omit<ISupportTeam, 'id' | 'createdDate' | 'modifiedDate'>
  ): Promise<ISupportTeam> {
    const now = new Date().toISOString();
    const newTeam: ISupportTeam = {
      teamCode: team.teamCode,
      teamName: team.teamName,
      description: team.description,
      status: team.status,
      id: `team-${Date.now()}`,
      createdDate: now,
      modifiedDate: now,
    };
    this._teams.unshift(newTeam);
    return { ...newTeam };
  }

  public async updateTeam(
    id: string,
    updates: Partial<ISupportTeam>
  ): Promise<ISupportTeam> {
    const index = this._teams.findIndex(t => t.id === id);
    if (index === -1) {
      throw new Error(`Team with ID ${id} not found.`);
    }
    const updated: ISupportTeam = {
      ...this._teams[index],
      ...updates,
      region: this._teams[index].region,
      modifiedDate: new Date().toISOString(),
    };
    this._teams[index] = updated;
    return { ...updated };
  }

  public async getTeamMembers(teamId: string): Promise<ITeamMember[]> {
    return this._members
      .filter(m => m.teamId === teamId)
      .map(m => ({ ...m }));
  }

  public async getAllMembers(): Promise<ITeamMember[]> {
    return this._members.map(m => ({ ...m }));
  }

  public async getActiveTeamsByMemberEmail(email: string): Promise<ISupportTeam[]> {
    const normalizedEmail = email.trim().toLowerCase();
    const memberTeamIds = this._members
      .filter((member) => member.employeeId.toLowerCase() === normalizedEmail)
      .map((member) => member.teamId);
    return this._teams
      .filter((team) => team.status === 'Active' && memberTeamIds.indexOf(team.id) >= 0)
      .map((team) => ({ ...team }));
  }

  public async updateTeamMembers(
    teamId: string,
    members: ITeamMember[]
  ): Promise<ITeamMember[]> {
    const teamIndex = this._teams.findIndex(t => t.id === teamId);
    if (teamIndex !== -1) {
      this._teams[teamIndex].modifiedDate = new Date().toISOString();
    }
    this._members = this._members.filter(m => m.teamId !== teamId);
    const updatedMembers = members.map((m, idx) => ({
      ...m,
      teamId,
      id: m.id || `tm-${Date.now()}-${idx}`,
    }));
    this._members.push(...updatedMembers);
    return updatedMembers.map(m => ({ ...m }));
  }
}
