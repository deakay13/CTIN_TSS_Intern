import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import type { ISupportAccess } from "@features/supportAccess";
import type { ISupportProject } from "@features/supportCatalog";

import type { ISlaPolicyAdministrationRecord, ISlaPolicyDraftInput } from "../models/ISlaPolicyAdministration";
import type { ISlaPolicyCatalog } from "../models/ISlaPolicyCatalog";
import type { TicketSlaLifecycleState } from "../models/ITicketSlaLifecycle";
import { useSlaAdministrationVM } from "../viewmodels/useSlaAdministrationVM";
import styles from "./SlaManagementPage.module.scss";

export interface ISlaManagementPageProps {
  actor: ISupportAccess;
  catalog: ISlaPolicyCatalog;
  projects: readonly ISupportProject[];
}

type SlaSection = "definitions" | "mappings" | "calendars" | "warnings" | "events";

const initialDraft = (): ISlaPolicyDraftInput => ({
  code: "",
  name: "",
  severity: "Medium",
  calendarType: "AlwaysOn",
  responseMinutes: 60,
  resolutionMinutes: 1440,
  effectiveFrom: new Date().toISOString().slice(0, 10),
  priority: 10,
  isDefault: false,
});

const SECTION_LABELS: Readonly<Record<SlaSection, string>> = {
  definitions: "SLA Definitions",
  mappings: "Project Mapping",
  calendars: "Business Calendar",
  warnings: "Warning Policy",
  events: "SLA Events",
};

const stateLabel = (state: TicketSlaLifecycleState): string => ({
  NotStarted: "Chưa bắt đầu",
  OnTrack: "Đúng hạn",
  Warning: "Cảnh báo",
  AtRisk: "Có rủi ro",
  Breached: "Vi phạm",
  Met: "Đạt SLA",
  Paused: "Tạm dừng",
  NotConfigured: "Chưa cấu hình",
})[state];

const Definitions: React.FC<{
  policies: readonly ISlaPolicyAdministrationRecord[];
  publish: (draft: ISlaPolicyDraftInput) => void;
  archive: (id: number) => void;
  canManage: boolean;
}> = ({ policies, publish, archive, canManage }) => {
  const [draft, setDraft] = React.useState<ISlaPolicyDraftInput>(initialDraft);
  return (
    <>
      {!canManage && <p className={styles.readOnlyNotice}>Bạn chỉ có quyền xem SLA catalog.</p>}
      {canManage && <form
        className={styles.formGrid}
        onSubmit={(event) => {
          event.preventDefault();
          publish(draft);
          setDraft(initialDraft());
        }}
      >
        <input required placeholder="Mã SLA" value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} />
        <input required placeholder="Tên SLA" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        <select value={draft.severity} onChange={(event) => setDraft({ ...draft, severity: event.target.value as ISlaPolicyDraftInput["severity"] })}>
          <option>Critical</option><option>High</option><option>Medium</option><option>Low</option>
        </select>
        <input aria-label="Response minutes" type="number" min={1} value={draft.responseMinutes} onChange={(event) => setDraft({ ...draft, responseMinutes: Number(event.target.value) })} />
        <input aria-label="Resolution minutes" type="number" min={1} value={draft.resolutionMinutes || ""} onChange={(event) => setDraft({ ...draft, resolutionMinutes: Number(event.target.value) })} />
        <button className={styles.primaryButton} type="submit">Publish SLA</button>
      </form>}
      <div className={styles.tableScroll}>
        <table>
          <thead><tr><th>Mã / Severity</th><th>Response · Resolution</th><th>Version</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{policies.map((policy) => (
            <tr key={policy.id}>
              <td><strong>{policy.code}</strong><small>{policy.severity}</small></td>
              <td>{policy.responseMinutes}m · {policy.resolutionMinutes}m</td>
              <td>v{policy.version}</td>
              <td>{policy.status}</td>
              <td>{canManage && policy.status !== "Archived" && <button type="button" onClick={() => archive(policy.id)}>Archive</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
};

type SlaAdministrationVM = ReturnType<typeof useSlaAdministrationVM>;

const SlaControlActions: React.FC<{ vm: SlaAdministrationVM }> = ({ vm }) => {
  const [pauseReason, setPauseReason] = React.useState("");
  const [decisionNote, setDecisionNote] = React.useState("");
  const [recalculationReason, setRecalculationReason] = React.useState("");
  const [showRecalculation, setShowRecalculation] = React.useState(false);
  const pause = vm.ticketSla.snapshot.activePause;
  const canApprove = vm.commandActor.role === "TeamLead" || vm.commandActor.role === "SlaAdmin";

  return (
    <section className={styles.controlPanel}>
      <header>
        <div><small>Quyền hiện tại</small><strong>{vm.commandActor.role}</strong></div>
        <div><small>Pause workflow</small><strong>{pause?.status || "Không có yêu cầu"}</strong></div>
      </header>
      {!pause && (
        <div className={styles.controlRow}>
          <input value={pauseReason} onChange={(event) => setPauseReason(event.target.value)} placeholder="Lý do yêu cầu pause..." />
          <button type="button" onClick={() => { if (vm.requestPause(pauseReason)) setPauseReason(""); }}>Gửi yêu cầu pause</button>
        </div>
      )}
      {pause?.status === "PendingApproval" && canApprove && (
        <div className={styles.controlRow}>
          <input value={decisionNote} onChange={(event) => setDecisionNote(event.target.value)} placeholder="Ghi chú phê duyệt / từ chối..." />
          <button className={styles.primaryButton} type="button" onClick={vm.approvePause}>Phê duyệt pause</button>
          <button type="button" onClick={() => { if (vm.rejectPause(decisionNote)) setDecisionNote(""); }}>Từ chối</button>
        </div>
      )}
      {pause?.status === "Approved" && canApprove && (
        <div className={styles.controlRow}>
          <span>Đang pause: {pause.reason}</span>
          <button className={styles.primaryButton} type="button" onClick={vm.resumeSla}>Resume SLA</button>
        </div>
      )}
      {canApprove && <button type="button" onClick={() => setShowRecalculation(true)}>Recalculate SLA</button>}
      {showRecalculation && (
        <div className={styles.modalBackdrop}>
          <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="sla-recalculation-title">
            <h3 id="sla-recalculation-title">Xác nhận recalculation SLA</h3>
            <p>Ticket <strong>{vm.ticketSlaReadModel.ticketCode}</strong></p>
            <p>Policy hiện tại: <strong>{vm.ticketSlaReadModel.policyCode} · v{vm.ticketSlaReadModel.policyVersion}</strong></p>
            <p>Policy mới: <strong>SLA-CRIT · v2</strong>. Thao tác sẽ được ghi audit before/after.</p>
            <textarea rows={4} value={recalculationReason} onChange={(event) => setRecalculationReason(event.target.value)} placeholder="Lý do recalculation bắt buộc..." />
            <div className={styles.actions}>
              <button type="button" onClick={() => setShowRecalculation(false)}>Hủy</button>
              <button className={styles.primaryButton} type="button" onClick={() => {
                if (vm.recalculateSla(recalculationReason)) {
                  setRecalculationReason("");
                  setShowRecalculation(false);
                }
              }}>Xác nhận và ghi audit</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export const SlaManagementPage: React.FC<ISlaManagementPageProps> = ({ actor }) => {
  const vm = useSlaAdministrationVM(actor);
  const [active, setActive] = React.useState<SlaSection>("definitions");
  const [eventKeyword, setEventKeyword] = React.useState("");
  const [eventState, setEventState] = React.useState<"All" | TicketSlaLifecycleState>("All");
  const events = vm.ticketSlaReadModel.events.filter((event) =>
    (!eventKeyword || event.ticketCode.toLowerCase().indexOf(eventKeyword.toLowerCase()) >= 0) &&
    (eventState === "All" || event.state === eventState));

  const calendarView = (
    <>
      {vm.canManageCatalog && <button type="button" onClick={() => vm.saveCalendar({
        id: Date.now(),
        code: "VN-CUSTOM",
        name: "Lịch tùy chỉnh",
        timeZone: "Asia/Ho_Chi_Minh",
        workingPeriods: [{ weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 }],
        holidays: [],
        isActive: true,
      })}>Thêm calendar mock</button>}
      <div className={styles.tableScroll}><table><thead><tr><th>Mã</th><th>Timezone</th><th>Periods</th><th>Trạng thái</th></tr></thead><tbody>
        {vm.calendars.map((calendar) => <tr key={calendar.id}><td>{calendar.code}</td><td>{calendar.timeZone}</td><td>{calendar.workingPeriods.length}</td><td>{calendar.isActive ? "Active" : "Inactive"}</td></tr>)}
      </tbody></table></div>
    </>
  );
  const mappingView = (
    <>
      {vm.canManageCatalog && <button type="button" onClick={() => vm.saveMapping({ projectId: 1, severity: "Critical", slaDefinitionId: vm.policies[0]?.id || 0, priority: 10, effectiveFrom: new Date().toISOString().slice(0, 10), isDefault: false })}>Lưu mapping mock</button>}
      <p>Preview Project 1 / Critical: <strong>{vm.preview(1, "Critical").policy?.code || "SLA Not Configured"}</strong></p>
      <div className={styles.tableScroll}><table><thead><tr><th>Project</th><th>Severity</th><th>SLA</th><th>Priority</th></tr></thead><tbody>
        {vm.mappings.map((mapping) => <tr key={mapping.id}><td>{mapping.projectId}</td><td>{mapping.severity}</td><td>{mapping.slaDefinitionId}</td><td>{mapping.priority}</td></tr>)}
      </tbody></table></div>
    </>
  );
  const warningView = (
    <div className={styles.tableScroll}><table><thead><tr><th>Milestone</th><th>Threshold</th><th>Action</th><th>Recipients</th></tr></thead><tbody>
      {vm.warnings.map((warning) => <tr key={warning.id}><td>{warning.milestone}</td><td>{warning.thresholdPercent ? `${warning.thresholdPercent}%` : `${warning.thresholdMinutes}m`}</td><td>{warning.action}</td><td>{warning.recipients.join(", ")}</td></tr>)}
    </tbody></table></div>
  );
  const eventView = (
    <>
      <section className={styles.snapshotCard}>
        <div><small>Ticket</small><strong>{vm.ticketSlaReadModel.ticketCode}</strong></div>
        <div><small>Policy snapshot</small><strong>{vm.ticketSlaReadModel.policyCode} · v{vm.ticketSlaReadModel.policyVersion}</strong></div>
        <div><small>Trạng thái</small><strong>{stateLabel(vm.ticketSlaReadModel.state)}</strong></div>
      </section>
      <SlaControlActions vm={vm} />
      <div className={styles.actions}>
        <button type="button" onClick={vm.monitorTicket}>Chạy SLA monitor</button>
        <button type="button" onClick={vm.recordFirstResponse}>Ghi first response</button>
        <button className={styles.primaryButton} type="button" onClick={vm.resolveTicket}>Resolve ticket</button>
      </div>
      <div className={styles.targetGrid}>{vm.ticketSlaReadModel.targets.map((target) => (
        <article key={target.target}>
          <small>{target.target}</small>
          <strong>{target.remainingMinutes} phút còn lại</strong>
          <span>{stateLabel(target.state)} · Due {target.dueAt.toLocaleString()}</span>
        </article>
      ))}</div>
      <div className={styles.filters}>
        <input aria-label="Tìm event theo ticket" placeholder="Tìm Ticket..." value={eventKeyword} onChange={(event) => setEventKeyword(event.target.value)} />
        <select aria-label="Lọc trạng thái event" value={eventState} onChange={(event) => setEventState(event.target.value as typeof eventState)}>
          <option value="All">Tất cả trạng thái</option>
          {(["OnTrack", "Warning", "AtRisk", "Breached", "Met", "Paused", "NotConfigured"] as TicketSlaLifecycleState[]).map((state) => <option key={state} value={state}>{stateLabel(state)}</option>)}
        </select>
      </div>
      <ol className={styles.timeline}>{events.map((event) => (
        <li key={event.eventKey}>
          <span className={styles.timelineDot} />
          <div><strong>{event.type}</strong><p>{event.ticketCode} · {event.actor}</p><time>{event.occurredAt.toLocaleString()}</time></div>
        </li>
      ))}</ol>
    </>
  );

  return (
    <PageLayout title="Chính sách SLA" description="Quản trị policy, calendar, mapping, cảnh báo và vòng đời Ticket SLA.">
      <div className={styles.shell}>
        <aside className={styles.menu}>
          <strong>CẤU HÌNH SLA</strong>
          {Object.keys(SECTION_LABELS).map((key) => {
            const section = key as SlaSection;
            return <button className={active === section ? styles.active : ""} key={section} type="button" onClick={() => setActive(section)}>{SECTION_LABELS[section]}</button>;
          })}
        </aside>
        <main className={styles.content}>
          <header><span>TSS / Admin / <strong>SLA</strong></span><span>System Admin</span></header>
          <h2>{SECTION_LABELS[active]}</h2>
          {vm.error && <p className={styles.error}>{vm.error}</p>}
          {active === "definitions" && <Definitions policies={vm.policies} publish={vm.publish} archive={vm.archive} canManage={vm.canManageCatalog} />}
          {active === "calendars" && calendarView}
          {active === "mappings" && mappingView}
          {active === "warnings" && warningView}
          {active === "events" && eventView}
        </main>
      </div>
    </PageLayout>
  );
};
