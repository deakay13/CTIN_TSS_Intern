import { GatewayError } from './contract.mjs';
import { quoted, positiveId } from './sharepoint.mjs';

const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const text = value => typeof value === 'string' ? value.trim() || undefined : undefined;
export function normalizeScopeJson(value) {
  if (typeof value !== 'string') return '{}';
  const match = value.trim().match(/^<div\b[^>]*>([\s\S]*)<\/div>$/i);
  if (!match) return value;
  const decoded = match[1].replace(/&quot;/gi, '"').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCharCode(parseInt(decimal, 10))).trim();
  try { JSON.parse(decoded); return decoded; } catch { return value; }
}
export async function loadPermissionData(sp, email) {
  const [sets, assignments, mappings, members] = await Promise.all([
    sp.all('TSS_PermissionSets', ['Id', 'Title', 'PermissionSetCode', 'Description']),
    sp.all('TSS_PermissionAssignments', ['Id', 'Title', 'PrincipalKey', 'PrincipalType', 'DataScopeJson', 'IsActive',
      'PermissionSetId/Id', 'PermissionSetId/Title', 'PermissionSetId/PermissionSetCode'], { expand: ['PermissionSetId'] }),
    sp.all('TSS_PermissionSetActions', ['Id', 'PermissionSetId/Id', 'PermissionActionId/Id', 'PermissionActionId/ActionCode', 'PermissionActionId/Title'],
      { expand: ['PermissionSetId', 'PermissionActionId'] }),
    sp.all('TSS_TeamMembers', ['Id', 'EmployeeId/EMail', 'TeamId/Id', 'TeamId/TeamCode', 'TeamId/IsActive'],
      { expand: ['EmployeeId', 'TeamId'], filter: `EmployeeId/EMail eq ${quoted(email)}` }),
  ]);
  const setIds = new Set();
  const setCodes = new Set();
  const permissionSets = sets.map(row => {
    const id = positiveId(row.Id);
    const code = row.PermissionSetCode || row.Title || '';
    if (!code || setIds.has(id) || setCodes.has(code)) throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
    setIds.add(id); setCodes.add(code);
    return { id, permissionSetCode: code, title: row.Title || code, description: row.Description || '',
      actionCodes: mappings.filter(m => m.PermissionSetId?.Id === id)
        .map(m => m.PermissionActionId?.ActionCode || m.PermissionActionId?.Title || '').filter(Boolean),
    };
  });
  const mappedAssignments = assignments.map(row => ({
    id: positiveId(row.Id), principalKey: row.PrincipalKey || row.Title || '', principalType: row.PrincipalType || 'User',
    permissionSetId: row.PermissionSetId?.Id || 0,
    permissionSetCode: row.PermissionSetId?.PermissionSetCode || row.PermissionSetId?.Title || '',
    dataScopeJson: normalizeScopeJson(row.DataScopeJson), isActive: row.IsActive === true,
  }));
  // Matches the current communication adapter: active support teams, no M365 expansion/bootstrap.
  const supportTeamKeys = [...new Set(members.filter(row => normalize(row.EmployeeId?.EMail) === normalize(email) && row.TeamId?.IsActive === true)
    .map(row => text(row.TeamId?.TeamCode)).filter(Boolean))];
  return { permissionSets, assignments: mappedAssignments, supportTeamKeys };
}

function snapshot(value) {
  if (value === undefined || value === null || value === '') return undefined;
  let serialized = typeof value === 'string' ? value.trim() : undefined;
  if (serialized && /<[a-z][\s\S]*>/i.test(serialized)) {
    serialized = serialized.replace(/<br\s*\/?>(\r?\n)?/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '').trim();
  }
  if (serialized !== undefined) {
    serialized = serialized.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).trim();
    if (!serialized) return undefined;
  }
  const parsed = serialized === undefined ? value : JSON.parse(serialized);
  if (!parsed) return undefined;
  if (typeof parsed !== 'object' || Array.isArray(parsed)) throw new GatewayError(503, 'TKT_COMM_PERMISSION_DENIED');
  return parsed;
}
export async function loadTicketResource(sp, ticketId) {
  const ticket = await sp.item('TSS_Tickets', ticketId, ['Id', 'CustomerCode', 'ProjectCode', 'CustomerSnapshotJson', 'ProjectSnapshotJson',
    'CustomerId/Id', 'CustomerId/CustomerCode', 'ProjectId/Id', 'ProjectId/ProjectCode', 'AssignedTeamId/Id', 'AssignedTeamId/TeamCode',
    'PrimaryAssignee/EMail', 'Author/EMail'], ['CustomerId', 'ProjectId', 'AssignedTeamId', 'PrimaryAssignee', 'Author']);
  if (!ticket) throw new GatewayError(403, 'TKT_COMM_PERMISSION_DENIED');
  const participants = await sp.all('TSS_TicketParticipants', ['Id', 'TicketId/Id', 'Role', 'IsActive', 'ParticipantId/EMail'],
    { expand: ['TicketId', 'ParticipantId'], filter: `TicketIdId eq ${positiveId(ticketId)}` });
  const active = participants.filter(row => row.IsActive === true || row.IsActive === 1 || ['true', '1'].includes(normalize(row.IsActive)));
  const customerId = ticket.CustomerId?.Id;
  const projectId = ticket.ProjectId?.Id;
  const customer = customerId ? await sp.item('TSS_Customers', customerId, ['Id', 'Region']) : undefined;
  // Same snapshot precedence as TicketSharePointMapper; an existing snapshot is authoritative.
  const customerSnapshot = customerId ? snapshot(ticket.CustomerSnapshotJson) || { code: text(ticket.CustomerCode) || text(ticket.CustomerId?.CustomerCode) } : undefined;
  const projectSnapshot = projectId ? snapshot(ticket.ProjectSnapshotJson) || { code: text(ticket.ProjectCode) || text(ticket.ProjectId?.ProjectCode) } : undefined;
  const resource = {
    id: ticket.Id, regionKey: text(customer?.Region), assignedTeamKey: text(ticket.AssignedTeamId?.TeamCode),
    customerKey: customerSnapshot?.code || String(customerId || ''),
    projectKey: projectSnapshot?.code || String(projectId || ''),
    primaryAssigneeEmail: text(ticket.PrimaryAssignee?.EMail) || text(active.find(row => row.Role === 'Assignee')?.ParticipantId?.EMail),
    participantEmails: active.map(row => text(row.ParticipantId?.EMail)).filter(Boolean),
  };
  return { resource, readResource: { ...resource, createdByEmail: text(ticket.Author?.EMail) } };
}
