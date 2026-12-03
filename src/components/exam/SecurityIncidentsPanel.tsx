import { Badge, Card } from "@/components/ui";
import { securityReasonLabel, type SecurityIncidentView } from "@/lib/examSecurity";
import { SecurityIncidentActions } from "./SecurityIncidentActions";

function remaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(safe / 60);
  return `${minutes}:${String(safe % 60).padStart(2, "0")}`;
}

function statusTone(status: string): "amber" | "green" | "gray" {
  if (status === "open") return "amber";
  if (status === "continued" || status === "restarted") return "green";
  return "gray";
}

/**
 * Shared incident table for the Organization Admin and Super Admin dashboards.
 * The caller supplies the scoped rows and its own server action; the component
 * never queries or mutates anything itself.
 */
export function SecurityIncidentsPanel({
  incidents,
  action,
  canManage,
  title = "Security interruptions",
  description = "A native lockdown-window interruption automatically submitted the paper. Only an authorized administrator can continue or restart it.",
  showOrganization = false,
  formatDateTime,
}: {
  incidents: SecurityIncidentView[];
  action: (formData: FormData) => void | Promise<void>;
  canManage: boolean;
  title?: string;
  description?: string;
  showOrganization?: boolean;
  formatDateTime: (value: string) => string;
}) {
  return (
    <Card className="p-6">
      <h2 className="font-display text-lg font-semibold text-evergreen-950">{title}</h2>
      <p className="mt-1 text-xs text-ink-soft">{description}</p>
      {incidents.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-evergreen-900/25 bg-paper px-4 py-6 text-center text-sm text-ink-soft">
          No security interruptions recorded.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead>
              <tr className="border-b border-evergreen-900/10 text-xs uppercase tracking-wide text-ink-soft">
                <th className="py-2 pr-3">Student</th>
                <th className="py-2 pr-3">Examination</th>
                <th className="py-2 pr-3">Incident reason</th>
                <th className="py-2 pr-3">Attempt</th>
                <th className="py-2 pr-3">Submitted</th>
                <th className="py-2 pr-3">Time left</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Authorized action</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((incident) => (
                <tr key={incident.id} className="border-b border-evergreen-900/5 align-top last:border-0">
                  <td className="py-3 pr-3">
                    <span className="font-medium text-evergreen-950">{incident.student_name ?? "Candidate"}</span>
                    {incident.candidate_ref && <span className="block text-xs text-ink-soft">{incident.candidate_ref}</span>}
                  </td>
                  <td className="py-3 pr-3">
                    <span>{incident.exam_title ?? "Examination"}</span>
                    {showOrganization && incident.organization_name && (
                      <span className="block text-xs text-ink-soft">{incident.organization_name}</span>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <span>{securityReasonLabel(incident.reason)}</span>
                    <span className="block text-xs text-ink-soft">
                      {incident.reason}
                      {incident.event_count > 1 ? ` · ${incident.event_count} signals deduplicated` : ""}
                    </span>
                  </td>
                  <td className="py-3 pr-3">
                    <span className="font-medium">#{incident.attempt_number ?? 1}</span>
                    <span className="block text-xs text-ink-soft">{incident.attempt_status ?? "auto_submitted"}</span>
                  </td>
                  <td className="py-3 pr-3 text-ink-soft">{formatDateTime(incident.submitted_at)}</td>
                  <td className="py-3 pr-3 font-mono font-semibold tabular-nums text-evergreen-950">
                    {remaining(incident.remaining_seconds)}
                  </td>
                  <td className="py-3 pr-3">
                    <Badge tone={statusTone(incident.status)}>{incident.status}</Badge>
                    {incident.resolved_at && (
                      <span className="mt-1 block text-xs text-ink-soft">{formatDateTime(incident.resolved_at)}</span>
                    )}
                  </td>
                  <td className="py-3">
                    {incident.status === "open" && canManage ? (
                      <SecurityIncidentActions
                        action={action}
                        incidentId={incident.id}
                        examId={incident.exam_id}
                        studentName={incident.student_name ?? "this candidate"}
                        canContinue={incident.attempt_status === "auto_submitted"}
                        canRestart
                      />
                    ) : (
                      <span className="text-xs text-ink-soft">
                        {incident.status === "open"
                          ? "Requires an authorized administrator"
                          : incident.resolution_action === "continue"
                            ? "Same attempt restored"
                            : "New attempt created"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}