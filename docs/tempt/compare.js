const ExcelJS = require('exceljs');
const path = require('path');

function cleanCell(cell) {
  const val = cell.value;
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    if ("richText" in val && Array.isArray(val.richText)) return val.richText.map(t => t.text).join("").trim();
    if ("text" in val && val.text) return String(val.text).trim();
    if ("result" in val && val.result !== undefined) return String(val.result).trim();
    return "";
  }
  return String(val).trim();
}

async function inspect(filePath) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const sheet = wb.worksheets.find(s => !!s.name.match(/^\d{4}$/));
  if (!sheet) return { fileName: path.basename(filePath), projects: [] };
  const projects = [];
  for (let r = 3; r <= sheet.rowCount; r += 3) {
    const row = sheet.getRow(r);
    const projCode = cleanCell(row.getCell(2));
    const projName = cleanCell(row.getCell(3));
    if (!projCode && !projName) continue;
    const empCode = cleanCell(row.getCell(6));
    const role = cleanCell(row.getCell(7));
    let effortWeeks = 0, totalEffort = 0;
    const rowEffort = sheet.getRow(r + 1);
    for (let c = 23; c <= 74; c++) {
      const v = rowEffort.getCell(c).value;
      let effort = 0;
      if (v !== null && v !== undefined && v !== '') {
        if (typeof v === 'number') effort = v;
        else if (typeof v === 'object' && v !== null && 'result' in v) effort = parseFloat(String(v.result)) || 0;
        else effort = parseFloat(String(v)) || 0;
      }
      if (effort > 0) { effortWeeks++; totalEffort += effort; }
    }
    projects.push({ projCode, projName, empCode, role, effortWeeks, totalEffort: Math.round(totalEffort * 100) / 100 });
  }
  return { fileName: path.basename(filePath), projects };
}

(async () => {
  const dir = path.join(__dirname);
  const files = [
    path.join(dir, 'Báo cáo công việc tuần_KhoiTH (1).xlsx'),
    path.join(dir, 'Báo cáo công việc tuần_TienNM.xlsx')
  ];
  const allData = [];
  for (const f of files) { allData.push(await inspect(f)); }
  const projMap = new Map();
  for (const fd of allData) {
    for (const p of fd.projects) {
      const key = p.projName.trim().toLowerCase();
      if (!projMap.has(key)) projMap.set(key, []);
      projMap.get(key).push({ fileName: fd.fileName, ...p });
    }
  }
  for (const fd of allData) {
    console.log('\n' + '='.repeat(80));
    console.log('FILE: ' + fd.fileName);
    console.log('='.repeat(80));
    for (const p of fd.projects) {
      console.log(`  [${p.projCode}] ${p.projName} | NV: ${p.empCode} | Vai tro: ${p.role} | ${p.effortWeeks} tuan | ${p.totalEffort}%`);
    }
  }
  console.log('\n' + '='.repeat(80));
  console.log('DU AN TRUNG GIUA 2 FILE:');
  console.log('='.repeat(80));
  let cnt = 0;
  for (const [, entries] of projMap.entries()) {
    if (new Set(entries.map(e => e.fileName)).size > 1) {
      cnt++;
      console.log('\n  Du an: "' + entries[0].projName + '"');
      for (const e of entries) {
        console.log('    - ' + e.fileName + ': NV=' + e.empCode + ', Vai tro=' + e.role + ', ' + e.effortWeeks + ' tuan, ' + e.totalEffort + '%');
      }
    }
  }
  if (!cnt) console.log('  >> Khong co du an trung.');
  else console.log('\n  >> Tong: ' + cnt + ' du an trung.');
})();
