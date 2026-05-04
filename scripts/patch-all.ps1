$f = 'd:\CTIN-SRM\ctin-srm\src\features\projects\pages\listPage\ListPage.tsx'
$content = [System.IO.File]::ReadAllText($f)

# 1. Add Tab Types
$content = $content.Replace(
    'type ProjectPanelTabId = "detail" | "history" | "sync";',
    'type ProjectPanelTabId = "detail" | "history" | "sync" | "report";'
)
$content = $content.Replace(
    'const PROJECT_PANEL_SYNC_TAB: TabItem = { id: "sync", label: "Đồng bộ" };',
    "const PROJECT_PANEL_SYNC_TAB: TabItem = { id: `"sync`", label: `"Đồng bộ`" };`nconst PROJECT_PANEL_REPORT_TAB: TabItem = { id: `"report`", label: `"Báo cáo`" };"
)

# 2. Update Tabs Logic
$tabsLogicOrig = @"
  const isManager = ctx.scopeInfo?.role === SRMRole.Manager;
  const canUseProjectSync = isManager;
  const projectPanelTabs = React.useMemo(
    () => (canUseProjectSync ? [...PROJECT_PANEL_BASE_TABS, PROJECT_PANEL_SYNC_TAB] : PROJECT_PANEL_BASE_TABS),
    [canUseProjectSync],
  );
"@
$tabsLogicNew = @"
  const isManager = ctx.scopeInfo?.role === SRMRole.Manager;
  const canUseProjectSync = isManager;
  const canViewReport = ctx.isManager || ctx.isUnitManager;
  const projectPanelTabs = React.useMemo(() => {
    let tabs = [...PROJECT_PANEL_BASE_TABS];
    if (canViewReport) tabs.push(PROJECT_PANEL_REPORT_TAB);
    if (canUseProjectSync) tabs.push(PROJECT_PANEL_SYNC_TAB);
    return tabs;
  }, [canUseProjectSync, canViewReport]);
"@
$content = $content.Replace($tabsLogicOrig, $tabsLogicNew)

# 3. Add State and Effect
$stateInjection = @"
  // ── Project Report tab state ─────────────────────────────────────────────
  const [projectReports, setProjectReports] = React.useState<any[]>([]);
  const [projectReportsLoading, setProjectReportsLoading] = React.useState(false);

  React.useEffect(() => {
    if (projectPanelActiveTab === "report" && historyPanelProject) {
      setProjectReportsLoading(true);
      ctx.worklogRepo.getByProjectId(historyPanelProject.id)
        .then(logs => {
          let filtered = logs;
          
          if (ctx.timeFilterMode === "week") {
            filtered = logs.filter(l => l.week === ctx.currentWeek && l.year === ctx.currentYear);
          } else if (ctx.timeFilterMode === "month") {
            filtered = logs.filter(l => {
              const d = new Date(l.createdAt);
              return l.year === ctx.currentYear && (d.getMonth() + 1) === ctx.currentMonth;
            });
          } else if (ctx.timeFilterMode === "quarter") {
            filtered = logs.filter(l => {
              const d = new Date(l.createdAt);
              return l.year === ctx.currentYear && (Math.floor(d.getMonth() / 3) + 1) === ctx.currentQuarter;
            });
          } else if (ctx.timeFilterMode === "year") {
            filtered = logs.filter(l => l.year === ctx.currentYear);
          }
          
          if (ctx.isUnitManager && !ctx.isManager && ctx.deptEmails && ctx.deptEmails.length > 0) {
            const lowerEmails = ctx.deptEmails.map(e => e.toLowerCase());
            filtered = filtered.filter(l => lowerEmails.includes(l.employeeEmail.toLowerCase()));
          }
          
          setProjectReports(filtered);
        })
        .finally(() => setProjectReportsLoading(false));
    }
  }, [projectPanelActiveTab, historyPanelProject, ctx]);

  const handleSyncClick = React.useCallback(async (project: IProject) => {
"@
$content = $content.Replace("  const handleSyncClick = React.useCallback(async (project: IProject) => {", $stateInjection)

# 4. Add UI
$uiInjection = @"
            )}

            {projectPanelActiveTab === "report" && (
              <div className={styles.projectPanelSyncBody} style={{ padding: 16 }}>
                {projectReportsLoading ? (
                  <div className={styles.projectPanelLoading}>
                    <Icon iconName="Sync" style={{ animation: "spin 1s linear infinite" }} />
                    <span>Đang tải báo cáo...</span>
                  </div>
                ) : projectReports.length === 0 ? (
                  <div className={styles.historyPanelEmpty}>
                    <Icon iconName="ReportDocument" />
                    <p>Chưa có báo cáo nào trong thời gian này.</p>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div style={{ backgroundColor: "#f3f4f6", padding: 12, borderRadius: 8 }}>
                      <h4 style={{ margin: "0 0 8px 0", fontSize: 13, color: "#374151" }}>TỔNG QUAN</h4>
                      <div style={{ display: "flex", gap: 24, fontSize: 13 }}>
                        <div>
                          <div style={{ color: "#6b7280" }}>Nỗ lực trong kỳ</div>
                          <div style={{ fontWeight: 600 }}>{projectReports.reduce((acc, r) => acc + (r.effort || 0), 0)} giờ</div>
                        </div>
                        <div>
                          <div style={{ color: "#6b7280" }}>Nhân sự báo cáo</div>
                          <div style={{ fontWeight: 600 }}>{new Set(projectReports.map(r => r.employeeEmail)).size}</div>
                        </div>
                      </div>
                    </div>
                    
                    <div className={styles.historyPanelTimeline}>
                      {projectReports.map((evt, idx) => (
                        <div key={evt.id} className={styles.historyPanelItem}>
                          {idx < projectReports.length - 1 && <div className={styles.historyPanelLine} />}
                          <div className={styles.historyPanelDot} />
                          <article className={styles.historyEventCard} style={{ backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 12, width: "100%" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                              <div>
                                <strong style={{ color: "#111827" }}>{evt.employeeName}</strong>
                                <span style={{ color: "#6b7280", fontSize: 12, marginLeft: 8 }}>Tuần {evt.week}/{evt.year}</span>
                              </div>
                              <span style={{ fontSize: 12, fontWeight: 500, color: "#059669", backgroundColor: "#ecfdf5", padding: "2px 6px", borderRadius: 4 }}>
                                {evt.effort}h
                              </span>
                            </div>
                            
                            <div style={{ fontSize: 13, color: "#374151", marginBottom: 12 }}>
                              <div style={{ fontWeight: 500 }}>Tiến độ: {evt.currentProgress || evt.phaseTitle || "—"}</div>
                              <div style={{ marginTop: 4 }}>{evt.description}</div>
                            </div>

                            {evt.risk && (
                              <div style={{ backgroundColor: "#fef2f2", color: "#991b1b", padding: "8px 12px", borderRadius: 6, fontSize: 13, marginBottom: 8, borderLeft: "3px solid #ef4444" }}>
                                <strong>⚠️ Rủi ro/Khó khăn:</strong> {evt.risk}
                              </div>
                            )}

                            {evt.recommendation && (
                              <div style={{ backgroundColor: "#eff6ff", color: "#1e40af", padding: "8px 12px", borderRadius: 6, fontSize: 13, marginBottom: 8, borderLeft: "3px solid #3b82f6" }}>
                                <strong>💡 Đề xuất:</strong> {evt.recommendation}
                              </div>
                            )}

                            {evt.nextPlan && (
                              <div style={{ fontSize: 13, color: "#4b5563", marginTop: 8 }}>
                                <strong>⏭ Kế hoạch tới:</strong> {evt.nextPlan}
                              </div>
                            )}
                          </article>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
"@

$content = $content.Replace(@"
              </div>
            )}
          </div>
        </SidePanel>
"@, @"
              </div>
            )}
$uiInjection
          </div>
        </SidePanel>
"@)

[System.IO.File]::WriteAllText($f, $content)
Write-Host "Patched All!"
