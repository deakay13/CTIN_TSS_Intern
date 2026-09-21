"use strict";

function key(value) { return String(value || "").trim().toLocaleLowerCase(); }
function date(value) { const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || "").trim()); return match ? match[1] : String(value || "").trim(); }

function buildProjectPoDeviceImportCheck(snapshot, parsedRows) {
  const projects = new Map((snapshot.projects || []).map(item => [key(item.projectCode), item]));
  const devices = new Map((snapshot.devices || []).map(item => [key(item.serialNumber), item]));
  const existingPos = new Set((snapshot.projectPos || []).map(item => key(item.projectPoKey || `${item.projectId}|${item.poCode}`)));
  const existingAssignments = new Set((snapshot.assignments || []).map(item => key(item.projectPoDeviceKey || `${item.projectPoId}|${item.deviceId}`)));
  const groups = new Map();
  const unassignedDevices = [];
  const conflicts = [];

  (parsedRows || []).forEach(row => {
    const project = projects.get(key(row.projectCode));
    const device = devices.get(key(row.serialNumber));
    if (!String(row.po || "").trim()) {
      if (device) unassignedDevices.push({ projectCode: row.projectCode, deviceId: device.id, serialNumber: row.serialNumber, sourceRow: row.sourceRow });
      return;
    }
    if (!project) { conflicts.push({ code: "ProjectNotFound", projectCode: row.projectCode, sourceRows: [row.sourceRow] }); return; }
    const groupKey = `${project.id}|${key(row.po)}`;
    const group = groups.get(groupKey) || { projectId: project.id, projectCode: row.projectCode, poCode: String(row.po).trim(), datePairs: new Set(), sourceRows: [], devices: [] };
    group.datePairs.add(`${date(row.startDate)}|${date(row.endDate)}`);
    group.sourceRows.push(row.sourceRow);
    if (device) group.devices.push(device);
    groups.set(groupKey, group);
  });

  const expectedProjectPos = [];
  const expectedAssignments = [];
  groups.forEach((group, projectPoKey) => {
    if (group.datePairs.size > 1) {
      conflicts.push({ code: "ProjectPoDateConflict", projectCode: group.projectCode, poCode: group.poCode, sourceRows: group.sourceRows });
      return;
    }
    const pair = Array.from(group.datePairs)[0] || "|";
    const [serviceStartDate, serviceEndDate] = pair.split("|");
    const current = (snapshot.projectPos || []).find(item => key(item.projectPoKey || `${item.projectId}|${item.poCode}`) === key(projectPoKey));
    expectedProjectPos.push({ projectId: group.projectId, poCode: group.poCode, projectPoKey, serviceStartDate, serviceEndDate, exists: existingPos.has(key(projectPoKey)) });
    group.devices.forEach(device => {
      const assignmentKey = current ? `${current.id}|${device.id}` : `${projectPoKey}|${device.id}`;
      expectedAssignments.push({ projectPoKey, deviceId: device.id, serialNumber: device.serialNumber, exists: existingAssignments.has(key(assignmentKey)) });
    });
  });
  return {
    expectedProjectPos,
    expectedAssignments,
    unassignedDevices,
    conflicts,
    totals: { projectPos: expectedProjectPos.length, assignments: expectedAssignments.length, unassignedDevices: unassignedDevices.length, conflicts: conflicts.length },
  };
}

function checkSupportPeriodAssignments(assignments) {
  const keys = new Set(), devices = new Set(), issues = [];
  assignments.forEach(item => {
    const projectId = Number(item.projectId), deviceId = Number(item.deviceId), poId = Number(item.projectPoId || 0);
    const start = date(item.supportStartAt), end = date(item.supportEndAt);
    const expectedKey = poId ? `${poId}|${deviceId}` : `legacy|${projectId}|${deviceId}|${start || "none"}|${end || "none"}`;
    const actualKey = item.key || item.projectPoDeviceKey;
    if (!Number.isInteger(projectId) || projectId <= 0 || !Number.isInteger(deviceId) || deviceId <= 0) issues.push({ id: item.id, code: "InvalidIdentity" });
    if (actualKey !== expectedKey) issues.push({ id: item.id, code: "InvalidPeriodKey", expectedKey });
    if (keys.has(actualKey)) issues.push({ id: item.id, code: "DuplicatePeriodKey" });
    if (start && end && start > end) issues.push({ id: item.id, code: "InvalidDateOrder" });
    keys.add(actualKey);
    devices.add(deviceId);
  });
  return { periodCount: assignments.length, uniqueDeviceCount: devices.size, issues };
}

module.exports = { buildProjectPoDeviceImportCheck, checkSupportPeriodAssignments };

if (require.main === module) {
  console.error("Công cụ này chỉ đối soát dữ liệu đọc vào và không hỗ trợ --apply.");
  process.exitCode = 1;
}
