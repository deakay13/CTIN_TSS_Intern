# CTIN-TSS Executive Journey Simplification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dense CTIN-TSS 16:9 system journey with a five-stage executive diagram that reads in ten seconds while preserving the business meaning of all seven modules.

**Architecture:** Keep one self-contained SVG as the editable source and replace its diagram body with five equal journey stages, one concise SLA rail, one three-item foundation rail, and one feedback loop. Rasterize the SVG with Sharp to a matching 1920 × 1080 PNG, then enforce both a low-text-density contract and visual layout checks.

**Tech Stack:** Native SVG, Segoe UI, PowerShell, bundled Node.js with Sharp, Python Pillow.

---

## File map

- Read: `C:/Users/ASUS/Documents/company-project/ctin-tss/docs/superpowers/specs/2026-08-12-ctin-tss-executive-journey-simplification-design.md` — approved simplification contract.
- Modify: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg` — self-contained vector master.
- Regenerate: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png` — presentation-ready raster artifact.
- Create: `C:/Users/ASUS/Documents/company-project/ctin-tss/docs/superpowers/plans/2026-08-12-ctin-tss-executive-journey-simplification.md` — this implementation plan.
- Do not modify application source, package manifests, dependencies, configuration, or existing user changes.

## Fixed simplified content

| Stage ID | Number | Title | Subtitle | Icon |
| --- | --- | --- | --- | --- |
| `phase-intake` | 1 | Tiếp nhận | Đa kênh | `icon-channel` |
| `phase-confirm` | 2 | Xác nhận | Chuẩn hóa thông tin | `icon-inbox` |
| `phase-coordinate` | 3 | Điều phối | Tạo phiếu · Phân công | `icon-ticket` |
| `phase-resolve` | 4 | Xử lý theo SLA | Theo dõi · Phản hồi · Kết quả | `icon-work` |
| `phase-improve` | 5 | Báo cáo & cải tiến | Dữ liệu cho quyết định | `icon-chart` |

Use these additional visible labels exactly:

- `SLA · Cam kết thời gian dịch vụ`
- `Quản trị`
- `Dữ liệu`
- `Biểu mẫu`
- `Một quy trình thống nhất, kiểm soát được và đo lường được.`

The five stages map to INT, TKT, SLA and REP; the three foundation labels map to ADM, MDM and FRM. Do not show module codes or any feature lists in the final visual.

## Fixed layout contract

- Canvas: 1920 × 1080; background `#F8FAFC`; safe area 72 px.
- Header: title at x=105/y=104, 48 px; subtitle at x=105/y=140, 24 px.
- Main cards: y=365, w=290, h=260, x=`105, 460, 815, 1170, 1525`; all five use 24 px radius.
- Main arrows: one 6 px blue arrow from each card to the next; arrows remain outside the cards.
- SLA rail: x=810, y=270, w=655, h=64, 18 px radius; it spans stages 3 and 4 and contains only the SLA label plus a clock icon.
- Foundation rail: x=105, y=735, w=1710, h=120, 20 px radius; three equal columns, each containing only one icon and its label.
- Feedback loop: a single teal dashed arrow from the final stage to the foundation rail; it has no text label.
- Footer: center the approved outcome sentence at y=972.
- The final SVG has no actor rail, automation label, exception rail, detailed module cards, capability lists, tooltips, buttons, external references, `<image>` tags or embedded scripts.

### Task 1: Establish the failing low-density acceptance check

**Files:**

- Test target: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`

- [ ] **Step 1: Run the acceptance check against the current dense SVG**

Run:

```powershell
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
$rawSvg = Get-Content -Raw -LiteralPath $svgPath
$legacyIds = @('actors','automation','exceptions','module-adm','module-mdm','module-frm')
$legacyPresent = $legacyIds | Where-Object { $rawSvg -match ('id="' + [regex]::Escape($_) + '"') }
$visibleLabels = [regex]::Matches($rawSvg, '(?s)<text\b[^>]*>(.*?)</text>') | ForEach-Object { ($_.Groups[1].Value -replace '<[^>]+>', '').Trim() } | Where-Object { $_ -and $_ -notmatch '^[1-5]$' }
if ($legacyPresent.Count -gt 0 -or $visibleLabels.Count -gt 18) {
  throw "Expected pre-implementation failure: legacy groups=$($legacyPresent -join ', '); visibleLabels=$($visibleLabels.Count)"
}
```

Expected: FAIL, because the old file contains legacy groups and more than 18 `<text>` elements.

- [ ] **Step 2: Capture the required final labels for the passing check**

Run:

```powershell
$requiredLabels = @(
  'Tiếp nhận', 'Đa kênh',
  'Xác nhận', 'Chuẩn hóa thông tin',
  'Điều phối', 'Tạo phiếu · Phân công',
  'Xử lý theo SLA', 'Theo dõi · Phản hồi · Kết quả',
  'Báo cáo & cải tiến', 'Dữ liệu cho quyết định',
  'SLA · Cam kết thời gian dịch vụ',
  'Quản trị', 'Dữ liệu', 'Biểu mẫu',
  'Một quy trình thống nhất, kiểm soát được và đo lường được.'
)
Write-Output "Final label contract: $($requiredLabels.Count) labels"
```

Expected: `Final label contract: 15 labels`.

### Task 2: Replace the SVG body with the five-stage executive journey

**Files:**

- Modify: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`

- [ ] **Step 1: Preserve the root, metadata, markers and icon symbols**

Keep the existing SVG root exactly as follows:

```xml
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080" role="img" aria-labelledby="journey-title journey-desc">
  <title id="journey-title">CTIN-TSS — Hành trình quản lý yêu cầu hỗ trợ kỹ thuật khép kín</title>
  <desc id="journey-desc">Sơ đồ năm chặng từ tiếp nhận yêu cầu đa kênh đến báo cáo và cải tiến, được hỗ trợ bởi quản trị, dữ liệu và biểu mẫu.</desc>
```

Keep `arrow-main`, `arrow-feedback`, and these icon symbols in `<defs>`: `icon-channel`, `icon-inbox`, `icon-ticket`, `icon-work`, `icon-chart`, `icon-clock`, `icon-shield`, `icon-database`, `icon-form`.

- [ ] **Step 2: Replace all visible content after `</defs>` with the minimal structure**

Delete these old groups completely: `header`, `automation`, `actors`, `module-sla`, `tkt-bracket`, `support-connectors`, `main-flow-arrows`, `stage-1` through `stage-6`, `exceptions`, `feedback-loop`, `module-adm`, `module-mdm`, `module-frm`, and `value-footer`.

Add this visible structure, using the fixed geometry above:

```xml
<rect width="1920" height="1080" fill="#F8FAFC"/>

<g id="executive-header">
  <text x="105" y="104" class="title">CTIN-TSS — Hành trình quản lý yêu cầu hỗ trợ kỹ thuật</text>
  <text x="105" y="140" class="subtitle">Từ yêu cầu đa kênh đến kiểm soát SLA và cải tiến vận hành</text>
</g>

<g id="sla-rail">
  <rect x="810" y="270" width="655" height="64" rx="18" fill="#FFF4CE" stroke="#B45309" stroke-width="2"/>
  <use href="#icon-clock" x="838" y="288" width="28" height="28" color="#B45309"/>
  <text x="878" y="313" class="stage-title" fill="#7C2D12">SLA · Cam kết thời gian dịch vụ</text>
</g>

<g id="main-journey">
</g>

<g id="foundation-rail">
  <rect x="105" y="735" width="1710" height="120" rx="20" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
  <path d="M675 755V835M1245 755V835" stroke="#D8E2EE" stroke-width="2"/>
  <use href="#icon-shield" x="244" y="770" width="34" height="34" color="#123B63"/>
  <text x="302" y="796" class="stage-title">Quản trị</text>
  <use href="#icon-database" x="814" y="770" width="34" height="34" color="#123B63"/>
  <text x="872" y="796" class="stage-title">Dữ liệu</text>
  <use href="#icon-form" x="1384" y="770" width="34" height="34" color="#123B63"/>
  <text x="1442" y="796" class="stage-title">Biểu mẫu</text>
</g>

<path id="improvement-loop" d="M1670 625V690H960V735" class="feedback-line"/>

<g id="executive-footer">
  <path d="M105 922H1815" stroke="#D8E2EE" stroke-width="2"/>
  <text x="960" y="972" class="stage-title" text-anchor="middle">Một quy trình thống nhất, kiểm soát được và đo lường được.</text>
</g>
```

- [ ] **Step 3: Create each phase with this exact reusable markup pattern**

For phase 1, write this concrete group and replicate its structure for the other four fixed rows:

```xml
<g id="phase-intake">
  <rect x="105" y="365" width="290" height="260" rx="24" fill="#FFFFFF" stroke="#D8E2EE" stroke-width="2"/>
  <circle cx="145" cy="412" r="24" fill="#E8F2FB"/>
  <text x="145" y="420" class="stage-title" text-anchor="middle" fill="#0F6CBD">1</text>
  <use href="#icon-channel" x="318" y="394" width="38" height="38" color="#0F6CBD"/>
  <text x="145" y="500" class="stage-title">Tiếp nhận</text>
  <text x="145" y="536" class="body">Đa kênh</text>
</g>
```

Use these concrete card x positions and colors for the remaining phases:

| Group | x | Number color | Icon color |
| --- | --- | --- | --- |
| `phase-confirm` | 460 | `#0F6CBD` | `#0F6CBD` |
| `phase-coordinate` | 815 | `#0F6CBD` | `#0F6CBD` |
| `phase-resolve` | 1170 | `#0F6CBD` | `#0F6CBD` |
| `phase-improve` | 1525 | `#0F766E` | `#0F766E` |

For each group, use the exact number, title, subtitle and icon from the fixed simplified content table. Place the icon at `x + 213`, y=394; place the number circle center at `x + 40`, y=412; place title and subtitle at `x + 40`, y=500 and y=536. Use the same 290 × 260 card geometry.

- [ ] **Step 4: Add only four main journey arrows**

Insert exactly these paths after the five phase groups:

```xml
<path d="M395 495H450" class="main-line"/>
<path d="M750 495H805" class="main-line"/>
<path d="M1105 495H1160" class="main-line"/>
<path d="M1460 495H1515" class="main-line"/>
```

Do not add loops, exception arrows, role lines, support connector lines, or extra labels.

- [ ] **Step 5: Ensure the font classes use the minimal readable scale**

Use these class declarations in `<style>`:

```css
.title { font-size: 48px; font-weight: 500; letter-spacing: -.45px; }
.subtitle { font-size: 24px; font-weight: 400; fill: #475569; }
.stage-title { font-size: 28px; font-weight: 500; }
.body { font-size: 24px; font-weight: 400; fill: #475569; }
.main-line { fill: none; stroke: #0F6CBD; stroke-width: 6; stroke-linecap: round; marker-end: url(#arrow-main); }
.feedback-line { fill: none; stroke: #0F766E; stroke-width: 3; stroke-dasharray: 10 9; stroke-linecap: round; marker-end: url(#arrow-feedback); }
```

Expected result: no CSS declaration for visible text smaller than 24 px.

### Task 3: Run the final SVG acceptance checks

**Files:**

- Test: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`

- [ ] **Step 1: Validate SVG XML, canvas, metadata and self-containment**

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
if ($rawSvg -match '(href|src)="https?://|<image|<script') { throw 'External or embedded executable content found.' }
Write-Output 'SVG metadata and self-containment validation passed.'
```

Expected: `SVG metadata and self-containment validation passed.`

- [ ] **Step 2: Validate simplified group, label and density contracts**

Run:

```powershell
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
$rawSvg = Get-Content -Raw -LiteralPath $svgPath
$requiredIds = @('phase-intake','phase-confirm','phase-coordinate','phase-resolve','phase-improve','sla-rail','foundation-rail','improvement-loop','executive-footer')
$legacyIds = @('actors','automation','exceptions','module-adm','module-mdm','module-frm','stage-1','stage-2','stage-3','stage-4','stage-5','stage-6')
$requiredLabels = @('Tiếp nhận','Đa kênh','Xác nhận','Chuẩn hóa thông tin','Điều phối','Tạo phiếu · Phân công','Xử lý theo SLA','Theo dõi · Phản hồi · Kết quả','Báo cáo & cải tiến','Dữ liệu cho quyết định','SLA · Cam kết thời gian dịch vụ','Quản trị','Dữ liệu','Biểu mẫu','Một quy trình thống nhất, kiểm soát được và đo lường được.')
$missingIds = $requiredIds | Where-Object { $rawSvg -notmatch ('id="' + [regex]::Escape($_) + '"') }
$legacyPresent = $legacyIds | Where-Object { $rawSvg -match ('id="' + [regex]::Escape($_) + '"') }
$missingLabels = $requiredLabels | Where-Object { $rawSvg -notmatch [regex]::Escape($_) }
$visibleLabels = [regex]::Matches($rawSvg, '(?s)<text\b[^>]*>(.*?)</text>') | ForEach-Object { ($_.Groups[1].Value -replace '<[^>]+>', '').Trim() } | Where-Object { $_ -and $_ -notmatch '^[1-5]$' }
if ($missingIds.Count -gt 0) { throw "Missing final SVG groups: $($missingIds -join ', ')" }
if ($legacyPresent.Count -gt 0) { throw "Legacy groups remain: $($legacyPresent -join ', ')" }
if ($missingLabels.Count -gt 0) { throw "Missing final labels: $($missingLabels -join ', ')" }
if ($visibleLabels.Count -gt 18) { throw "Too many visible label clusters: $($visibleLabels.Count); maximum is 18." }
Write-Output "Simplification validation passed: $($visibleLabels.Count) visible labels, five stages and three foundations."
```

Expected: `Simplification validation passed:` followed by a text-element count not greater than 18.

- [ ] **Step 3: Validate the Vietnamese-only visible-label rule and type scale**

Run:

```powershell
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
$rawSvg = Get-Content -Raw -LiteralPath $svgPath
$forbiddenEnglish = @('Email','Teams','Ticket','Retry','Saved View','Automation','Workflow','Customer','Project','Device','Attachment','Confirm','Reject','Duplicate','Cancel')
$visibleLabelText = (([regex]::Matches($rawSvg, '(?s)<text\b[^>]*>(.*?)</text>') | ForEach-Object { $_.Groups[1].Value -replace '<[^>]+>', '' }) -join ' ')
$foundEnglish = $forbiddenEnglish | Where-Object { $visibleLabelText -match [regex]::Escape($_) }
$fontSizes = [regex]::Matches($rawSvg, 'font-size:\s*(\d+)px') | ForEach-Object { [int]$_.Groups[1].Value }
if ($foundEnglish.Count -gt 0) { throw "Visible English labels found: $($foundEnglish -join ', ')" }
if (($fontSizes | Measure-Object -Minimum).Minimum -lt 24) { throw 'Visible text smaller than 24 px found.' }
Write-Output "Vietnamese label and typography validation passed. Minimum font size: $(($fontSizes | Measure-Object -Minimum).Minimum) px"
```

Expected: `Vietnamese label and typography validation passed. Minimum font size: 24 px`.

### Task 4: Regenerate the PNG and perform visual QA

**Files:**

- Read: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`
- Regenerate: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png`

- [ ] **Step 1: Rasterize the SVG with Sharp**

Run:

```powershell
$nodeExecutable = 'C:/Users/ASUS/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe'
$sharpModule = 'C:/Users/ASUS/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp'
$svgPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg'
$pngPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png'
& $nodeExecutable -e 'const sharp=require(process.argv[1]); sharp(process.argv[2],{density:144}).resize(1920,1080,{fit:"fill"}).png().toFile(process.argv[3]).then(info=>console.log(JSON.stringify(info))).catch(error=>{console.error(error);process.exit(1);});' $sharpModule $svgPath $pngPath
```

Expected: JSON with `"format":"png"`, `"width":1920`, and `"height":1080`.

- [ ] **Step 2: Validate PNG dimensions and non-blank output**

Run:

```powershell
$pythonExecutable = 'C:/Users/ASUS/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
$pngPath = 'C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png'
& $pythonExecutable -c "from PIL import Image, ImageStat; import sys; image=Image.open(sys.argv[1]).convert('RGB'); assert image.size == (1920,1080), image.size; variance=max(ImageStat.Stat(image).var); assert variance > 50, variance; print(f'PNG validation passed: {image.size[0]}x{image.size[1]}, variance={variance:.2f}')" $pngPath
```

Expected: `PNG validation passed: 1920x1080` followed by a variance greater than 50.

- [ ] **Step 3: Inspect at original and scaled detail**

Open the PNG via `view_image` with `detail: original`, then `detail: high`. Confirm all of the following:

- title and five-stage direction are clear before reading subtitles;
- every stage has only title/subtitle, with no list-like text;
- SLA visually spans only chặng 3–4;
- the three foundation labels read as support, not steps in the main flow;
- the dashed loop is subordinate to the blue journey arrows;
- no text is clipped, overlapped, or crossed by an arrow;
- only navy, blue, teal and amber are used semantically; each has a label/icon counterpart;
- text remains legible in the scaled rendition.

Expected: all checks pass. If a defect is observed, alter only the relevant SVG coordinates/text and rerun Tasks 3–4 before re-inspection.

### Task 5: Final handoff

**Files:**

- Verify: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg`
- Verify: `C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png`

- [ ] **Step 1: Rerun all SVG and PNG checks once**

Run the three commands in Task 3 and the two commands in Task 4. Expected: all commands exit 0.

- [ ] **Step 2: Confirm repository changes remain documentation-only**

Run:

```powershell
git status --short
```

Expected: application changes made by the user remain untouched; this task contributes only its design/plan Markdown documents in the repository. SVG and PNG reside in the visualization directory outside the repository.

- [ ] **Step 3: Leave everything unstaged and hand off both artifacts**

Do not run git add, commit, push, merge, rebase, tag or pull-request commands. Present the PNG inline and give clickable links to both final files.
