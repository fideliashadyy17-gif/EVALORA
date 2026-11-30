"use client";

import { useMemo, useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { MathWorkspaceSheet } from "@/components/response/MathWorkspaceSheet";
import {
  MATH_WORKSPACE_LIMITS,
  MATH_WORKSPACE_SECTION_KINDS,
  MATH_WORKSPACE_TEMPLATES,
  MATH_WORKSPACE_TOOLS,
  mathWorkspaceProblems,
  nextSectionId,
  normaliseMathWorkspace,
  sectionDefaults,
  sectionMarksTotal,
  templateDefinition,
  type MathWorkspaceDefinition,
  type MathWorkspaceSection,
  type MathWorkspaceSectionKind,
  type MathWorkspaceTemplate,
  type MathWorkspaceTool,
} from "@/lib/mathWorkspace";

/**
 * Teacher authoring for a Mathematical Problem Solving question.
 *
 * A form, not a JSON editor. The teacher picks a template, edits the sections
 * the candidate will see, chooses the tools the sheet offers, and previews the
 * exact student interface — the preview is the shipping `MathWorkspaceSheet`
 * with no persistence, so what the teacher sees is what the candidate gets.
 *
 * The value it edits is the stored `config.math_workspace` object. Nothing here
 * invents a second schema: `normaliseMathWorkspace` is the only reader, and it
 * is the same function the paper, the marker and the PDF use.
 */

const TEMPLATE_LABELS: Record<MathWorkspaceTemplate, { label: string; hint: string }> = {
  primary: {
    label: "Primary — Solution and Operation",
    hint: "Data at the top, then a Solution column beside an Operation column, separated by a vertical rule. The Beninese primary composition format.",
  },
  secondary: {
    label: "Secondary — Solution rédigée",
    hint: "One large, continuous Solution area. Reasoning, equations, calculations and the conclusion written as one piece.",
  },
  custom: {
    label: "Custom — your own layout",
    hint: "Start from one section and add only the parts this problem needs: Data, Solution, Operation, Diagram, Justification, Conclusion.",
  },
};

const TOOL_LABELS: Record<MathWorkspaceTool, { label: string; hint: string }> = {
  writing: { label: "Writing and mathematics", hint: "Text, equations, fractions, roots, tables of symbols." },
  operations: { label: "Column calculations", hint: "Vertical addition, subtraction, multiplication and long division." },
  diagram: { label: "Graphs, geometry and charts", hint: "Insert an editable figure inside a section." },
  table: { label: "Tables", hint: "A table inside the written answer." },
};

const SECTION_LABELS: Record<MathWorkspaceSectionKind, string> = {
  data: "Data / Données",
  solution: "Solution",
  operation: "Operation",
  diagram: "Diagram",
  justification: "Justification",
  conclusion: "Conclusion",
  custom: "Custom section",
};

export function MathWorkspaceEditor({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (next: Record<string, unknown>) => void;
}) {
  const definition = useMemo(() => normaliseMathWorkspace(value), [value]);
  const [showPreview, setShowPreview] = useState(false);
  const [previewAnswer, setPreviewAnswer] = useState<unknown>(null);

  const patch = (next: Partial<MathWorkspaceDefinition>) => onChange({ ...definition, ...next });

  const setTemplate = (template: MathWorkspaceTemplate) => {
    // Switching template RESETS the sheet to that template's sections. Keeping
    // the old ones would leave a "Primary" question with a single Solution
    // column and no Operation, which is not what the teacher just chose. The
    // instruction warns them, and nothing is saved until they save the question.
    const next = templateDefinition(template);
    onChange({ ...next });
  };

  const setSection = (id: string, next: Partial<MathWorkspaceSection>) =>
    patch({ sections: definition.sections.map((section) => (section.id === id ? { ...section, ...next } : section)) });

  const addSection = (kind: MathWorkspaceSectionKind) => {
    if (definition.sections.length >= MATH_WORKSPACE_LIMITS.sections) return;
    const defaults = sectionDefaults(kind);
    const id = nextSectionId(definition.sections.map((section) => section.id));
    patch({
      // A new section joins the band of the section it follows, so adding
      // "Conclusion" under a two-column row lands below it rather than
      // squeezing itself into the same row.
      sections: [...definition.sections, {
        id,
        kind,
        marks: 0,
        ...defaults,
        label: SECTION_LABELS[kind],
        row: definition.sections.reduce((last, section) => Math.max(last, section.row), 0),
      }],
    });
  };

  const removeSection = (id: string) => {
    // At least one section always remains: a sheet with nowhere to write cannot
    // be answered, and `normaliseMathWorkspace` would silently restore a
    // template the teacher did not pick.
    if (definition.sections.length <= 1) return;
    patch({ sections: definition.sections.filter((section) => section.id !== id) });
  };

  const moveSection = (id: string, delta: number) => {
    const index = definition.sections.findIndex((section) => section.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= definition.sections.length) return;
    const sections = [...definition.sections];
    [sections[index], sections[target]] = [sections[target], sections[index]];
    patch({ sections });
  };

  const toggleTool = (tool: MathWorkspaceTool) => {
    const has = definition.tools.includes(tool);
    // "writing" is the floor and cannot be switched off; the sheet would have
    // no surface at all.
    if (tool === "writing") return;
    patch({ tools: has ? definition.tools.filter((entry) => entry !== tool) : [...definition.tools, tool] });
  };

  const problems = mathWorkspaceProblems(definition);
  const declaredMarks = sectionMarksTotal(definition);

  return (
    <div className="mwe-root" data-math-workspace-editor>
      <div className="mwe-head">
        <Field label="Response format" hint={TEMPLATE_LABELS[definition.template].hint}>
          <Select
            value={definition.template}
            onChange={(event) => setTemplate(event.target.value as MathWorkspaceTemplate)}
            aria-label="Response format"
          >
            {MATH_WORKSPACE_TEMPLATES.map((template) => (
              <option key={template} value={template}>{TEMPLATE_LABELS[template].label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Instruction shown above the sheet" hint="Leave empty to use the format's own instruction.">
          <Input
            value={definition.instructions}
            maxLength={MATH_WORKSPACE_LIMITS.instructions}
            onChange={(event) => patch({ instructions: event.target.value })}
            placeholder={templateDefinition(definition.template).instructions}
            aria-label="Sheet instruction"
          />
        </Field>
      </div>

      <section className="mwe-panel" aria-labelledby="mwe-sections-heading">
        <div className="mwe-panel-head">
          <h4 id="mwe-sections-heading">
            Sections the candidate writes in <span className="mwe-count">{definition.sections.length}</span>
          </h4>
          <span className="mwe-hint">{declaredMarks > 0 ? `${declaredMarks} marks declared across sections` : "Marks are set on the question itself"}</span>
        </div>

        <div className="mwe-sections">
          {definition.sections.map((section, index) => (
            <div key={section.id} className="mwe-section" data-mwe-section={section.kind}>
              <div className="mwe-section-row">
                <span className="mwe-index" aria-hidden="true">{index + 1}</span>
                <Input
                  value={section.label}
                  onChange={(event) => setSection(section.id, { label: event.target.value })}
                  aria-label={`Heading of section ${index + 1}`}
                  placeholder={SECTION_LABELS[section.kind]}
                />
                <Select
                  value={section.kind}
                  onChange={(event) => {
                    const kind = event.target.value as MathWorkspaceSectionKind;
                    const defaults = sectionDefaults(kind);
                    setSection(section.id, { kind, hint: section.hint || defaults.hint });
                  }}
                  aria-label={`Kind of section ${index + 1}`}
                >
                  {MATH_WORKSPACE_SECTION_KINDS.map((kind) => (
                    <option key={kind} value={kind}>{SECTION_LABELS[kind]}</option>
                  ))}
                </Select>
              </div>

              <div className="mwe-section-row">
                <Input
                  value={section.hint}
                  onChange={(event) => setSection(section.id, { hint: event.target.value })}
                  aria-label={`Hint under section ${index + 1}`}
                  placeholder="A short line under the heading (optional)"
                />
                <label className="mwe-number">
                  <span>Width</span>
                  <Input
                    value={String(section.width)}
                    onChange={(event) => setSection(section.id, { width: Number(event.target.value) || section.width })}
                    inputMode="numeric"
                    aria-label={`Width of section ${index + 1}`}
                    title="Share of the row, 20–100. Two 50s sit side by side."
                  />
                </label>
                <label className="mwe-number">
                  <span>Height</span>
                  <Input
                    value={String(section.minHeight)}
                    onChange={(event) => setSection(section.id, { minHeight: Number(event.target.value) || section.minHeight })}
                    inputMode="numeric"
                    aria-label={`Writing height of section ${index + 1}`}
                    title="Minimum writing height in pixels"
                  />
                </label>
                <div className="mwe-section-actions">
                  <button type="button" className="mwe-icon" onClick={() => moveSection(section.id, -1)} disabled={index === 0} aria-label={`Move section ${index + 1} up`}>↑</button>
                  <button type="button" className="mwe-icon" onClick={() => moveSection(section.id, 1)} disabled={index === definition.sections.length - 1} aria-label={`Move section ${index + 1} down`}>↓</button>
                  <button type="button" className="mwe-icon" onClick={() => removeSection(section.id)} disabled={definition.sections.length <= 1} aria-label={`Remove section ${index + 1}`}>✕</button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mwe-add">
          <span className="mwe-hint">Add a section:</span>
          {(Object.keys(SECTION_LABELS) as MathWorkspaceSectionKind[]).map((kind) => (
            <Button
              key={kind}
              type="button"
              variant="ghost"
              onClick={() => addSection(kind)}
              disabled={definition.sections.length >= MATH_WORKSPACE_LIMITS.sections}
            >
              + {SECTION_LABELS[kind]}
            </Button>
          ))}
        </div>
      </section>

      <section className="mwe-panel" aria-labelledby="mwe-tools-heading">
        <h4 id="mwe-tools-heading">Tools available on the sheet</h4>
        <div className="mwe-tools">
          {MATH_WORKSPACE_TOOLS.map((tool) => {
            const on = definition.tools.includes(tool);
            const locked = tool === "writing";
            return (
              <label key={tool} className={`mwe-tool${on ? " is-on" : ""}`}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={locked}
                  onChange={() => toggleTool(tool)}
                  aria-label={TOOL_LABELS[tool].label}
                />
                <span>
                  <strong>{TOOL_LABELS[tool].label}</strong>
                  <span className="mwe-tool-hint">{locked ? "Always on — the sheet needs a writing surface." : TOOL_LABELS[tool].hint}</span>
                </span>
              </label>
            );
          })}
        </div>
        <label className="mwe-tool">
          <input
            type="checkbox"
            checked={definition.divider}
            onChange={(event) => patch({ divider: event.target.checked })}
            aria-label="Vertical rule between side-by-side sections"
          />
          <span>
            <strong>Vertical rule between side-by-side sections</strong>
            <span className="mwe-tool-hint">The Primary format draws a rule between Solution and Operation.</span>
          </span>
        </label>
      </section>

      <section className="mwe-panel" aria-labelledby="mwe-preview-heading">
        <div className="mwe-panel-head">
          <h4 id="mwe-preview-heading">Preview the student experience</h4>
          <Button type="button" variant="ghost" onClick={() => setShowPreview((current) => !current)}>
            {showPreview ? "Hide preview" : "Show preview"}
          </Button>
        </div>
        {showPreview && (
          <div className="mwe-preview">
            <MathWorkspaceSheet
              definition={definition}
              value={previewAnswer}
              questionId="teacher-preview"
              fieldId="preview"
              onChange={(answer) => setPreviewAnswer(answer)}
            />
            <p className="mwe-hint">This preview is not marked and is not saved; it is the exact component a candidate gets.</p>
          </div>
        )}
      </section>

      {problems.length > 0 ? (
        <div role="alert" className="mwe-problems">
          <p className="mwe-problems-title">Fix these before publishing:</p>
          <ul>
            {problems.map((problem) => <li key={`${problem.code}-${problem.message}`}>{problem.message}</li>)}
          </ul>
        </div>
      ) : (
        <p className="mwe-ready" role="status">This response sheet is ready to publish.</p>
      )}
    </div>
  );
}

/** The stored form: `config.math_workspace`. */
export function mathWorkspaceToConfig(definition: MathWorkspaceDefinition): Record<string, unknown> {
  const normalised = normaliseMathWorkspace(definition);
  return {
    template: normalised.template,
    instructions: normalised.instructions,
    sections: normalised.sections,
    dataProvided: normalised.dataProvided,
    tools: normalised.tools,
    divider: normalised.divider,
  };
}

/** Re-create the editor's value from stored configuration. */
export function mathWorkspaceFromConfig(raw: unknown): MathWorkspaceDefinition {
  return normaliseMathWorkspace(raw);
}
