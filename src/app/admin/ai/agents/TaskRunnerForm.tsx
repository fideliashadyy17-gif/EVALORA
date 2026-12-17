"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui";
import { runPlatformTaskAction, type TaskRunState } from "./actions";

/**
 * The AI Agent task runner: a task in, a plan out, permitted steps executed
 * (multi-step) and reported. When an agent credential is chosen, the run is
 * narrowed to that agent's permissions and journaled under its name.
 */
export function TaskRunnerForm({ agents }: { agents: { id: string; name: string; status: string }[] }) {
  const [state, formAction, pending] = useActionState<TaskRunState | null, FormData>(
    runPlatformTaskAction,
    null,
  );
  const approved = agents.filter((a) => a.status === "approved");
  return (
    <form action={formAction} className="mt-3 space-y-3">
      <div>
        <label htmlFor="task" className="block text-xs font-semibold text-evergreen-900">
          Task
        </label>
        <textarea
          id="task"
          name="task"
          rows={3}
          maxLength={4000}
          placeholder='e.g. "Summarise platform usage and flag any institution that is suspended."'
          className="mt-1 w-full rounded-xl border border-evergreen-900/20 bg-white px-3 py-2 text-sm text-evergreen-950 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
        />
      </div>
      {approved.length > 0 && (
        <div>
          <label htmlFor="agent_id" className="block text-xs font-semibold text-evergreen-900">
            Run as (optional — your own identity by default)
          </label>
          <select
            id="agent_id"
            name="agent_id"
            defaultValue=""
            className="mt-1 w-full rounded-xl border border-evergreen-900/20 bg-white px-3 py-2 text-sm text-evergreen-950"
          >
            <option value="">My platform super admin identity</option>
            {approved.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Running the task…" : "Run task"}
      </Button>
      {state && (
        <div
          className={`rounded-xl border p-3 text-xs ${
            state.ok ? "border-emerald-600/30 bg-emerald-50/70" : "border-red-600/30 bg-red-50/70"
          }`}
        >
          <p className="font-semibold text-evergreen-950">{state.message}</p>
          {state.reply && <p className="mt-2 whitespace-pre-wrap text-evergreen-800">{state.reply}</p>}
          {state.executed && state.executed.length > 0 && (
            <ul className="mt-2 space-y-1 text-evergreen-800">
              {state.executed.map((line, i) => (
                <li key={i} className="font-mono text-[11px]">
                  {line}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
