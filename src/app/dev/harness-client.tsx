"use client";

/**
 * Client shells for the authoring harness.
 *
 * These are the real components with the same props the pages pass, so what the
 * browser check drives is the shipping UI. The only synthetic part is the
 * persistence boundary: `updateExamFormulaSheet` is a server action, and the
 * harness renders the card's form fields so the serialised payload can be
 * inspected exactly as a save would send it.
 */

import { useState } from "react";
import { MathInputEditor } from "@/components/math/MathInputEditor";
import { FormulaLibraryClient } from "@/components/formulas/FormulaLibraryClient";
import { ExamFormulaSheetCard } from "@/components/formulas/ExamFormulaSheetCard";
import { RichContentEditor } from "@/components/editor/RichContentEditor";
import { Card } from "@/components/ui";
import { emptyDoc, type RichDoc } from "@/lib/content";
import type { MathNode } from "@/lib/mathInput";

export function MathEditorHarness() {
  const [nodes, setNodes] = useState<MathNode[]>([]);
  return (
    <Card className="p-4">
      <MathInputEditor value={nodes} onChange={setNodes} />
    </Card>
  );
}

export function FormulaLibraryHarness() {
  return (
    <FormulaLibraryClient
      subjects={[]}
      grouped={[]}
      canEdit
    />
  );
}

export function FormulaSheetHarness() {
  return (
    <Card className="p-6">
      <ExamFormulaSheetCard
        examId="00000000-0000-4000-8000-00000000d3m0"
        library={[
          { id: "1", topic: "Algebra", chapter: "Quadratics", title: "Quadratic formula", latex: "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}", note: null },
          { id: "2", topic: "Mechanics", chapter: null, title: "Newton's second law", latex: "F=ma", note: "Force in newtons" },
        ]}
        sheet={{ title: "Formulas for this paper", enabled: true, groups: [{ title: "Algebra", items: [] }] }}
        canEdit
      />
    </Card>
  );
}

export function QuestionEditorHarness() {
  const [doc, setDoc] = useState<RichDoc>(() => emptyDoc());
  return (
    <Card className="p-4">
      <RichContentEditor value={doc} onChange={setDoc} ariaLabel="Question prompt" />
    </Card>
  );
}
