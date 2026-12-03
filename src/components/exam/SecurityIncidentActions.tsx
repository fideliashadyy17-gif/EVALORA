"use client";

import { Button } from "@/components/ui";

/**
 * Explicit, confirmed administrator authorization. The server action still
 * re-checks role, tenant, incident state and attempt state; this confirmation
 * only prevents an accidental click.
 */
export function SecurityIncidentActions({
  action,
  incidentId,
  examId,
  studentName,
  canContinue,
  canRestart,
}: {
  action: (formData: FormData) => void | Promise<void>;
  incidentId: string;
  examId: string;
  studentName: string;
  canContinue: boolean;
  canRestart: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {canContinue && (
        <form
          action={action}
          onSubmit={(event) => {
            if (
              !window.confirm(
                `CONTINUE EXAM for ${studentName}?\n\nThe same attempt and saved answers will be restored with only the server-recorded remaining time. The student must re-enter through EVALORA Secure Exam Browser.`,
              )
            ) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="incident_id" value={incidentId} />
          <input type="hidden" name="exam_id" value={examId} />
          <input type="hidden" name="operation" value="continue" />
          <Button type="submit" className="px-3 py-2 text-xs">Continue exam</Button>
        </form>
      )}
      {canRestart && (
        <form
          action={action}
          onSubmit={(event) => {
            if (
              !window.confirm(
                `RESTART EXAM for ${studentName}?\n\nThis creates a genuinely NEW attempt. The interrupted attempt, its answers, the incident and the audit history are preserved.`,
              )
            ) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="incident_id" value={incidentId} />
          <input type="hidden" name="exam_id" value={examId} />
          <input type="hidden" name="operation" value="restart" />
          <Button type="submit" variant="outline" className="px-3 py-2 text-xs">Restart exam</Button>
        </form>
      )}
    </div>
  );
}