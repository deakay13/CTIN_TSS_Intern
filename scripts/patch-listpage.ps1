$f = 'd:\CTIN-SRM\ctin-srm\src\features\projects\pages\listPage\ListPage.tsx'
$lines = [System.IO.File]::ReadAllLines($f)

# Build new content for lines 231-459 (0-indexed: 230-458)
$newBlock = @'
  // ── Search & filter state ─────────────────────────────────────────────────
  const [localSearch, setLocalSearch] = React.useState("");
  const debouncedSearch = useDebounce(localSearch, 250);

  const [filters, setFilters] = React.useState<IProjectFilters>(EMPTY_FILTERS);

  const [pendingFilters, setPendingFilters] = React.useState(filters);
  const [filterCalloutOpen, setFilterCalloutOpen] = React.useState(false);
  const filterBtnRef = React.useRef<HTMLButtonElement>(null);

  const activeFilterCount = React.useMemo(() => {
    const fieldKeys: (keyof IProjectFilters)[] = [
      "milestone", "status", "budget", "bu", "am", "leader", "member", "customer",
    ];
    return fieldKeys.filter((key) => !!filters[key]).length;
  }, [filters]);

  const hasAnyFilter = activeFilterCount > 0;

  // ── Time filter controls (wired to VM) ────────────────────────────────────
  const handleTimeModeChange = React.useCallback((mode: ProjectTimeFilterMode) => {
    ctx.setTimeFilterMode(mode);
    const now = new Date();
    if (mode === "month") ctx.setCurrentMonth(now.getMonth() + 1);
    if (mode === "quarter") ctx.setCurrentQuarter(Math.floor(now.getMonth() / 3) + 1);
  }, [ctx]);

  const renderQuickTimeControls = React.useCallback(() => {
    return (
      <div className={styles.timeFilterControls}>
        <select
          className={styles.timeFilterSelect}
          value={ctx.timeFilterMode}
          onChange={(event) => handleTimeModeChange(event.target.value as ProjectTimeFilterMode)}
          aria-label="Kiểu lọc thời gian"
        >
          {QUICK_TIME_MODE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {ctx.timeFilterMode === "week" && (
          <WeekSelector
            week={ctx.currentWeek}
            year={ctx.currentYear}
            onChange={(week, year) => {
              ctx.setCurrentWeek(week);
              ctx.setCurrentYear(year);
            }}
          />
        )}

        {ctx.timeFilterMode === "month" && (
          <select
            className={styles.timeFilterSelect}
            value={ctx.currentMonth}
            onChange={(event) => ctx.setCurrentMonth(Number(event.target.value))}
            aria-label="Chọn tháng"
          >
            {MONTH_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}

        {ctx.timeFilterMode === "quarter" && (
          <select
            className={styles.timeFilterSelect}
            value={ctx.currentQuarter}
            onChange={(event) => ctx.setCurrentQuarter(Number(event.target.value))}
            aria-label="Chọn quý"
          >
            {QUARTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}

        {ctx.timeFilterMode !== "week" && (
          <input
            className={styles.timeFilterYear}
            type="number"
            min="2000"
            max="2100"
            value={ctx.currentYear}
            onChange={(event) => {
              if (!event.target.value) return;
              const year = Number(event.target.value);
              if (Number.isFinite(year)) ctx.setCurrentYear(year);
            }}
            aria-label="Chọn năm"
          />
        )}
      </div>
    );
  }, [ctx, handleTimeModeChange]);
'@

$newLines = $newBlock -split "`n"

# Keep lines 1-230 (before), skip 231-459, keep 460+ (after)
$before = $lines[0..229]
$after = $lines[459..($lines.Length - 1)]

$result = $before + $newLines + $after

[System.IO.File]::WriteAllLines($f, $result)
Write-Output "Done. Original: $($lines.Length) lines, New: $($result.Length) lines"
