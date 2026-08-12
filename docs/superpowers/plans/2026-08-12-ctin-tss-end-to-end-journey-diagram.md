# CTIN-TSS End-to-End Journey Diagram Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a presentation-ready 16:9 SVG and a matching 1920 × 1080 PNG that explain the complete CTIN-TSS business journey to leaders and customers.

**Architecture:** Build one self-contained SVG as the editable source of truth, using only native SVG shapes, text, markers, and inline styles. Rasterize that SVG with the bundled Node.js runtime and Sharp, then validate content, dimensions, external references, and visual legibility before handoff.

**Tech Stack:** SVG 1.1/2-compatible markup, Segoe UI, PowerShell validation, bundled Node.js, Sharp, Python Pillow for metadata verification.

---

## File map

- Read: `C:/Users/ASUS/Documents/company-project/ctin-tss/docs/superpowers/specs/2026-08-12-ctin-tss-end-to-end-journey-diagram-design.md` — approved visual and content contract.
- Read: `C:/Users/ASUS/Documents/company-project/ctin-tss/.docs/documents/tss-srs-v2-ai-context.md` — authoritative business scope.
- Create: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg` — editable vector master.
- Create: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png` — presentation image.
- Do not modify application source, environment files, package manifests, lockfiles, or existing user changes.

## Fixed layout contract

The SVG uses a 1920 × 1080 viewBox and a 72 px safe area. Use these exact zones:

| Zone | Geometry | Responsibility |
| --- | --- | --- |
| Header | x=72, y=56, w=1776, h=100 | Title, subtitle, compact automation label |
| Actor rail | x=105, y=166, w=1710, h=58 | Five human roles aligned to their main stages |
| SLA rail | x=650, y=242, w=895, h=88 | SLA module spanning TKT stages 3–5 |
| TKT bracket | x=681, y=338, w=846, h=22 | One shared TKT ownership label |
| Main stages | y=370, h=320 | Six 270 px cards with 18 px gaps, starting x=105 |
| Exception rail | x=393, y=704, w=1134, h=42 | Reject/Duplicate, Pause/Resume, Escalation, Reopen/Cancel |
| Foundations | y=770, h=180 | ADM, MDM and FRM cards |
| Feedback path | y=748 | Dashed REP-to-foundation improvement loop |
| Value footer | x=105, y=990, w=1710, h=42 | Four business outcomes |

Main-stage x coordinates are `105, 393, 681, 969, 1257, 1545`; each stage is 270 px wide.

Foundation geometry is:

- ADM: x=105, y=770, w=545, h=180.
- MDM: x=687, y=770, w=545, h=180.
- FRM: x=1269, y=770, w=546, h=180.

## Fixed content contract

Use these visible labels, preserving Vietnamese diacritics:

| Stage | Title | Capability lines |
| --- | --- | --- |
| 1 | Tiếp nhận đa kênh | Email; Chat / Microsoft Teams; Hotline; Tạo Ticket thủ công |
| 2 | Chuẩn hóa Intake | Intake Queue • Chống trùng; Gợi ý Customer / Project / Serial; Rà soát • Attachment; Confirm • Reject • Duplicate; Convert Ticket • Phản hồi • Retry |
| 3 | Tạo & phân loại | Tạo từ Intake / thủ công; TicketCode • Snapshot dữ liệu; Xác nhận dịch vụ & thiết bị; Type • Severity • Priority; Triage • Đề xuất Support Team |
| 4 | Phân công & xử lý | Search • My Tickets • Team Queue; Assign • Reassign • Cộng tác; Workflow trạng thái; Worklog • Activity • Tệp đính kèm; Mốc phản hồi • Onsite • Workaround |
| 5 | Kiểm soát kết quả | Waiting / Hold • Pause / Resume; Escalation L1–L3 / Lãnh đạo; Resolve • Closure Form; Phê duyệt / Từ chối kết quả; Close • Reopen • Cancel |
| 6 | Điều hành & cải tiến | KPI • Bộ lọc • Drill-down; SLA Risk • Overdue • Timeline; Workload team / kỹ sư; Báo cáo Customer / Project; Export • Saved View |

Use these foundation lines:

- ADM — Quản trị & RBAC: `HRM & phân bổ nhân sự • Support Team & thành viên`; `Routing scope & đề xuất`; `Permission Action / Set / Assignment`; `Data Scope • Quyền hiệu lực • Audit`.
- MDM — Dữ liệu dùng chung: `Customer & Project`; `Device • Tra cứu / unique Serial`; `Lịch sử thay thế`; `Import / đối soát • Ngừng hiệu lực • Audit`.
- FRM — Biểu mẫu & Template: `Form Template • Version • Field Designer`; `Runtime • Render • Validation`; `Response theo version • Archive`; `Email Template • Biến an toàn • Preview / Publish / Audit`.

Use this SLA content on two lines below the SLA heading:

- `Policy & lịch • Publish/version • Mapping Project–Severity`
- `Deadline & event • Pause/resume • Cảnh báo/escalation • Recalculation`

Actor labels are `Khách hàng`, `Bộ phận tiếp nhận`, `Điều phối / Team Lead`, `Kỹ sư hỗ trợ`, and `Lãnh đạo`.

The footer is `Không bỏ sót yêu cầu · Rõ trách nhiệm · Kiểm soát SLA · Ra quyết định bằng dữ liệu`.

### Task 1: Establish a failing artifact contract

**Files:**
- Test target: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`

- [ ] **Step 1: Confirm the output directory is the approved task-owned location**

Run:

```powershell
$outputDirectory = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c'
$resolvedOutputDirectory = (Resolve-Path -LiteralPath $outputDirectory).Path
if ($resolvedOutputDirectory -ne 'C:\Users\ASUS\.codex\visualizations\2026\08\12\019ff3e2-d387-7740-823e-f9f3c42af55c') { throw "Unexpected output directory: $resolvedOutputDirectory" }
Write-Output "Output directory verified: $resolvedOutputDirectory"
```

Expected: `Output directory verified: C:\Users\ASUS\.codex\visualizations\2026\08\12\019ff3e2-d387-7740-823e-f9f3c42af55c`.

- [ ] **Step 2: Run the existence check before creating the SVG**

Run:

```powershell
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
if (-not (Test-Path -LiteralPath $svgPath)) { throw 'Expected pre-implementation failure: SVG does not exist.' }
```

Expected: FAIL with `Expected pre-implementation failure: SVG does not exist.` If a file already exists, inspect it and replace it only when it is clearly the artifact from this task.

### Task 2: Create the self-contained SVG master

**Files:**
- Create: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`

- [ ] **Step 1: Create the SVG root and semantic metadata with apply_patch**

The file must start with this structure and contain no external stylesheet, font, image, script, or network URL:

```xml
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080" role="img" aria-labelledby="journey-title journey-desc">
  <title id="journey-title">CTIN-TSS — Hành trình quản lý yêu cầu hỗ trợ kỹ thuật khép kín</title>
  <desc id="journey-desc">Sơ đồ tổng quan từ tiếp nhận yêu cầu đa kênh, chuẩn hóa Intake, tạo và xử lý Ticket theo SLA đến báo cáo và cải tiến vận hành; được hỗ trợ xuyên suốt bởi ADM, MDM và FRM.</desc>
  <defs>
    <marker id="arrow-main" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
      <path d="M 0 0 L 12 6 L 0 12 z" fill="#0F6CBD"/>
    </marker>
    <marker id="arrow-feedback" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
      <path d="M 0 0 L 12 6 L 0 12 z" fill="#0F766E"/>
    </marker>
    <style>
      text { font-family: "Segoe UI", Arial, sans-serif; fill: #0F172A; }
      .title { font-size: 48px; font-weight: 500; }
      .subtitle { font-size: 24px; font-weight: 400; fill: #475569; }
      .stage-title { font-size: 27px; font-weight: 500; }
      .module-title { font-size: 25px; font-weight: 500; }
      .body { font-size: 20px; font-weight: 400; }
      .small { font-size: 20px; font-weight: 400; fill: #475569; }
      .white { fill: #FFFFFF; }
      .main-line { fill: none; stroke: #0F6CBD; stroke-width: 6; stroke-linecap: round; marker-end: url(#arrow-main); }
      .support-line { fill: none; stroke: #94A3B8; stroke-width: 2; stroke-linecap: round; }
      .feedback-line { fill: none; stroke: #0F766E; stroke-width: 3; stroke-dasharray: 10 9; stroke-linecap: round; marker-end: url(#arrow-feedback); }
    </style>
  </defs>
  <rect width="1920" height="1080" fill="#F8FAFC"/>
</svg>
```

- [ ] **Step 2: Add reusable line-icon symbols inside defs**

Define symbols with these exact IDs: `icon-person`, `icon-gear`, `icon-channel`, `icon-inbox`, `icon-ticket`, `icon-work`, `icon-check`, `icon-chart`, `icon-clock`, `icon-shield`, `icon-database`, and `icon-form`. Each symbol uses a 24 × 24 viewBox, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.8"`, rounded caps, and no embedded text.

Verify the definitions before adding the diagram:

```powershell
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
$rawSvg = Get-Content -Raw -LiteralPath $svgPath
$iconIds = @('icon-person','icon-gear','icon-channel','icon-inbox','icon-ticket','icon-work','icon-check','icon-chart','icon-clock','icon-shield','icon-database','icon-form')
$missingIcons = $iconIds | Where-Object { $rawSvg -notmatch ('id="' + [regex]::Escape($_) + '"') }
if ($missingIcons.Count -gt 0) { throw "Missing icon symbols: $($missingIcons -join ', ')" }
Write-Output 'Icon symbols verified: 12'
```

Expected: `Icon symbols verified: 12`.

- [ ] **Step 3: Add header, actor rail and automation label**

Use `<g id="header">`, `<g id="actors">`, and `<g id="automation">`. Keep the title at x=105, y=103 and the subtitle at x=105, y=139. Place the automation label at x=1450, y=72 with the visible text `M365 Automation • Email • Thông báo • SLA • Retry`.

Place actor centers at x=`210, 525, 825, 1135, 1680`, y=194. Connect them with one thin neutral line behind the actor markers. Use icon plus label for every actor so role meaning does not depend on position.

- [ ] **Step 4: Add the six stage cards and main arrows**

Create groups `stage-1` through `stage-6` at the fixed x coordinates and y=370. Every group contains:

- a 270 × 320 white card with 16 px corner radius and #D8E2EE border;
- a 270 × 68 colored header;
- a numbered circle from 1 through 6;
- one stage icon;
- the exact title and capability lines from the fixed content contract;
- body text at 20 px with at least 24 px baseline spacing.

Add a visible `INT` module-code chip to stage 2 and a visible `REP` module-code chip to stage 6. Stages 3–5 receive their shared visible `TKT` code from the bracket in the next step. Use navy/blue headers for stages 1–5 and teal for stage 6. Connect adjacent cards with five arrow paths carrying class `main-line`. Keep arrow paths outside all text bounds.

- [ ] **Step 5: Add the SLA rail and shared TKT bracket**

Create `<g id="module-sla">` at x=650, y=242 with an 895 × 88 pale amber surface, #B45309 keyline, clock icon, title `SLA • Cam kết dịch vụ xuyên suốt`, and the two exact SLA content lines.

Create `<g id="tkt-bracket">` from x=681 to x=1527 at y=338. Label it `TKT • Vòng đời Ticket` and visually bind stages 3–5 without covering the SLA rail.

- [ ] **Step 6: Add exception loops and automation markers**

Create `<g id="exceptions">` in the exception rail. Use compact outlined labels and short curves:

- Under stage 2: `Reject / Duplicate` with a terminating branch.
- Under stages 4–5: `Pause / Resume` and `Escalation` with loop arrows returning to active handling.
- Under stage 5: `Reopen / Cancel`, with Reopen looping to stage 4 and Cancel ending locally.

Place gear markers at email ingestion, acknowledgement/retry, SLA warning/escalation, and notification after assignment/close. Keep these markers subordinate to the main arrows.

- [ ] **Step 7: Add ADM, MDM and FRM foundations plus feedback path**

Create groups `module-adm`, `module-mdm`, and `module-frm` with the exact foundation geometry and content. Use one consistent blue-gray surface and distinguish modules with title, code, and icon rather than separate saturated colors.

Draw support lines as follows:

- ADM to stages 2–6 for authorization, routing, teams and Data Scope.
- MDM to stages 2, 3 and 6 for Customer, Project, Device and Serial data.
- FRM to stages 2, 5 and 6 for email templates, closure form and response/report data.

Draw one feedback path from stage 6 to the foundation row with class `feedback-line` and visible label `Dữ liệu phục vụ cải tiến cấu hình & vận hành`.

- [ ] **Step 8: Add the value footer and close the SVG**

Create `<g id="value-footer">` at x=105, y=990. Use four icon-and-text segments separated by neutral dots. Render the exact approved footer content and keep the final visible element above y=1008 so the 72 px safe area remains intact.

### Task 3: Validate SVG structure and content

**Files:**
- Test: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`

- [ ] **Step 1: Parse the SVG and validate the canvas**

Run:

```powershell
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
$rawSvg = Get-Content -Raw -LiteralPath $svgPath
[xml]$svgDocument = $rawSvg
$root = $svgDocument.DocumentElement
if ($root.GetAttribute('width') -ne '1920') { throw 'SVG width must be 1920.' }
if ($root.GetAttribute('height') -ne '1080') { throw 'SVG height must be 1080.' }
if ($root.GetAttribute('viewBox') -ne '0 0 1920 1080') { throw 'SVG viewBox must be 0 0 1920 1080.' }
if ($rawSvg -notmatch '<title id="journey-title">') { throw 'SVG title is missing.' }
if ($rawSvg -notmatch '<desc id="journey-desc">') { throw 'SVG description is missing.' }
if ($rawSvg -match '(href|src)="https?://') { throw 'External network reference found.' }
Write-Output 'SVG canvas and metadata validation passed.'
```

Expected: `SVG canvas and metadata validation passed.`

- [ ] **Step 2: Validate module, stage and exception coverage**

Run:

```powershell
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
$rawSvg = Get-Content -Raw -LiteralPath $svgPath
$requiredIds = @('stage-1','stage-2','stage-3','stage-4','stage-5','stage-6','module-adm','module-mdm','module-sla','module-frm','exceptions','value-footer')
$requiredLabels = @('ADM','MDM','SLA','FRM','INT','TKT','REP','Reject / Duplicate','Pause / Resume','Escalation','Reopen / Cancel','Không bỏ sót yêu cầu','Ra quyết định bằng dữ liệu')
$missingIds = $requiredIds | Where-Object { $rawSvg -notmatch ('id="' + [regex]::Escape($_) + '"') }
$missingLabels = $requiredLabels | Where-Object { $rawSvg -notmatch [regex]::Escape($_) }
if ($missingIds.Count -gt 0) { throw "Missing SVG groups: $($missingIds -join ', ')" }
if ($missingLabels.Count -gt 0) { throw "Missing visible labels: $($missingLabels -join ', ')" }
Write-Output 'SVG content validation passed: 6 stages, 7 modules, exceptions and outcomes present.'
```

Expected: `SVG content validation passed: 6 stages, 7 modules, exceptions and outcomes present.`

- [ ] **Step 3: Verify no undersized visible text was introduced**

Run:

```powershell
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
$rawSvg = Get-Content -Raw -LiteralPath $svgPath
$fontSizes = [regex]::Matches($rawSvg, 'font-size:\s*(\d+)px') | ForEach-Object { [int]$_.Groups[1].Value }
$undersized = $fontSizes | Where-Object { $_ -lt 20 }
if ($undersized.Count -gt 0) { throw "Text smaller than 20 px found: $($undersized -join ', ')" }
Write-Output "Typography validation passed. Minimum declared font size: $($fontSizes | Measure-Object -Minimum | Select-Object -ExpandProperty Minimum) px"
```

Expected: `Typography validation passed. Minimum declared font size: 20 px`.

### Task 4: Render and validate the PNG

**Files:**
- Read: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`
- Create: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png`

- [ ] **Step 1: Rasterize the SVG with the bundled Node.js and Sharp**

Run:

```powershell
$nodeExecutable = 'C:/Users/ASUS/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe'
$sharpModule = 'C:/Users/ASUS/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp'
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
$pngPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png'
& $nodeExecutable -e "const sharp=require(process.argv[1]); sharp(process.argv[2],{density:144}).resize(1920,1080,{fit:'fill'}).png().toFile(process.argv[3]).then(info=>console.log(JSON.stringify(info))).catch(error=>{console.error(error);process.exit(1);});" $sharpModule $svgPath $pngPath
```

Expected: JSON containing `"format":"png"`, `"width":1920`, and `"height":1080`.

- [ ] **Step 2: Verify PNG dimensions and non-blank pixel variance with Pillow**

Run:

```powershell
$pythonExecutable = 'C:/Users/ASUS/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
$pngPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png'
& $pythonExecutable -c "from PIL import Image, ImageStat; import sys; image=Image.open(sys.argv[1]).convert('RGB'); assert image.size == (1920,1080), image.size; variance=ImageStat.Stat(image).var; assert max(variance) > 50, variance; print(f'PNG validation passed: {image.size[0]}x{image.size[1]}, variance={max(variance):.2f}')" $pngPath
```

Expected: `PNG validation passed: 1920x1080` followed by a variance greater than 50.

### Task 5: Perform visual QA and correct defects

**Files:**
- Modify if needed: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`
- Regenerate if needed: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png`

- [ ] **Step 1: Inspect the PNG at original detail**

Open the PNG with `view_image` using `detail: original`. Check all of the following in one pass:

- the title, six stages and direction are obvious within 10 seconds;
- no text is clipped, overlapped, too close to a card edge or crossed by a connector;
- the SLA rail clearly spans stages 3–5;
- ADM, MDM and FRM read as foundations rather than sequential stages;
- exception loops are visible but quieter than the main flow;
- the teal REP stage and amber SLA rail remain readable without relying on color alone;
- the 72 px safe area is visually respected.

Expected: all checks pass. If a check fails, identify the exact SVG group and geometry causing it.

- [ ] **Step 2: Correct only observed layout or text defects with apply_patch**

Use this correction order:

1. shorten a capability label without changing meaning;
2. split a line into two tspans while keeping 20 px text;
3. move the affected label or connector within its assigned zone;
4. increase local spacing by reducing decorative padding;
5. never shrink visible text below 20 px.

After every correction, rerun Task 3 and Task 4 before inspecting again.

- [ ] **Step 3: Inspect the PNG at normal resized detail**

Open the PNG with `view_image` using `detail: high`. Confirm the main story, module names, SLA rail and footer remain readable when the viewer scales the 1920 × 1080 image down.

Expected: the main flow and module names remain immediately legible; capability lines remain readable when the image is enlarged during presentation.

### Task 6: Final verification and handoff

**Files:**
- Verify: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`
- Verify: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png`

- [ ] **Step 1: Run the complete machine-check sequence once more**

Run all three Task 3 validators followed by both Task 4 commands. Expected: every command exits 0 and prints its documented success message.

- [ ] **Step 2: Confirm only the approved repository documentation was added**

Run:

```powershell
git status --short
```

Expected: the existing user changes remain untouched; this workflow adds only the approved design and plan Markdown files inside the repository. SVG and PNG remain in the task-owned visualization directory outside the repository.

- [ ] **Step 3: Leave all changes unstaged for user review**

Do not run git add, commit, push, merge, rebase or create a pull request. Present the PNG inline and provide clickable links to both SVG and PNG.
