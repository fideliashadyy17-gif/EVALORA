"use client";

import { GraphEditor } from "@/components/graph/GraphEditor";
import { GeometryEditor } from "@/components/geometry/GeometryEditor";
import { StatsEditor } from "@/components/stats/StatsEditor";
import { DataTableEditor } from "@/components/stats/DataTableEditor";
import { defaultDiagramRect, EDITOR_BOUNDS, FloatingWindow } from "@/components/FloatingWindow";
import { emptyGeometrySpec, normaliseGeometrySpec, type GeometrySpec } from "@/lib/geometrySpec";
import { emptyGraphSpec, normaliseGraphSpec, type GraphSpec } from "@/lib/graphSpec";
import { emptyStatsSpec, normaliseStatsSpec, type StatsSpec } from "@/lib/statsSpec";
import { emptyDataTableSpec, normaliseDataTableSpec, type DataTableSpec } from "@/lib/dataTableSpec";
import { useEffect, useState } from "react";
import type { DiagramKind, DiagramSpec } from "./diagramNodes";

const TITLES: Record<DiagramKind, string> = {
  graph: "Graph builder",
  geometry: "Geometry builder",
  statistics: "Statistics builder",
  data_table: "Table builder",
};

const DESCRIPTIONS: Record<DiagramKind, string> = {
  graph: "Plot functions or draw by hand. The graph is stored as editable data, not an image.",
  geometry: "Construct points, lines, circles and polygons. Measurements and derived points follow your construction.",
  statistics: "Enter data and choose a representation. The chart is stored as values, not as a picture.",
  data_table: "Build a table with fixed columns and rows. The cell positions survive into marking.",
};

/**
 * Floating, non-modal editor for one diagram embedded in a question.
 *
 * The question remains visible and editable while the builder floats beside it.
 * On desktop the window is small, draggable, resizable and collapsible; on a
 * phone it is a collapsible bottom sheet. The draft lives in this component's
 * state, so minimizing or closing the window never discards the graph; only an
 * explicit "Discard" clears it.
 */
export function DiagramEditorDialog({
  kind,
  initial,
  onSave,
  onClose,
}: {
  kind: DiagramKind;
  initial: unknown;
  onSave: (spec: DiagramSpec) => void;
  onClose: () => void;
}) {
  const [graph, setGraph] = useState<GraphSpec>(() => normaliseGraphSpec(kind === "graph" ? initial ?? emptyGraphSpec() : emptyGraphSpec()));
  const [geometry, setGeometry] = useState<GeometrySpec>(() => normaliseGeometrySpec(kind === "geometry" ? initial ?? emptyGeometrySpec() : emptyGeometrySpec()));
  const [statistics, setStatistics] = useState<StatsSpec>(() => normaliseStatsSpec(kind === "statistics" ? initial ?? emptyStatsSpec() : emptyStatsSpec()));
  const [dataTable, setDataTable] = useState<DataTableSpec>(() => normaliseDataTableSpec(kind === "data_table" ? initial ?? emptyDataTableSpec() : emptyDataTableSpec()));

  // Opening a different diagram resets the draft only when the kind changes.
  useEffect(() => {
    setGraph(normaliseGraphSpec(kind === "graph" ? initial ?? emptyGraphSpec() : emptyGraphSpec()));
    setGeometry(normaliseGeometrySpec(kind === "geometry" ? initial ?? emptyGeometrySpec() : emptyGeometrySpec()));
    setStatistics(normaliseStatsSpec(kind === "statistics" ? initial ?? emptyStatsSpec() : emptyStatsSpec()));
    setDataTable(normaliseDataTableSpec(kind === "data_table" ? initial ?? emptyDataTableSpec() : emptyDataTableSpec()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  function save() {
    if (kind === "graph") onSave(graph);
    else if (kind === "geometry") onSave(geometry);
    else if (kind === "statistics") onSave(statistics);
    else onSave(dataTable);
    onClose();
  }

  return (
    <FloatingWindow
      title={TITLES[kind]}
      subtitle={DESCRIPTIONS[kind]}
      launcherLabel={`Resume ${TITLES[kind].toLowerCase()}`}
      storageKey={`evalora-diagram-window-${kind}`}
      bounds={EDITOR_BOUNDS}
      defaultRect={defaultDiagramRect}
      initialOpen
      testId="diagram-editor-window"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            className="min-h-9 rounded-lg border border-evergreen-900/20 px-3 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-50"
            onClick={onClose}
          >
            Discard draft
          </button>
          <button
            type="button"
            className="min-h-9 rounded-lg bg-evergreen-700 px-4 text-xs font-semibold text-white hover:bg-evergreen-800"
            data-testid="diagram-editor-save"
            onClick={save}
          >
            Insert into question
          </button>
        </div>
      }
    >
      {kind === "graph" && <GraphEditor initial={graph} onChange={setGraph} title="Graph builder" />}
      {kind === "geometry" && <GeometryEditor initial={geometry} onChange={setGeometry} title="Geometry builder" />}
      {kind === "statistics" && <StatsEditor initial={statistics} onChange={setStatistics} />}
      {kind === "data_table" && <DataTableEditor spec={dataTable} onChange={setDataTable} title="Table builder" />}
    </FloatingWindow>
  );
}
