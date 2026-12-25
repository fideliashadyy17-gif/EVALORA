"use client";

import { createContext, useContext } from "react";

export interface ModuleSelection {
  selected: string[];
  toggleOne: (id: string) => void;
  busy: boolean;
  canDelete: boolean;
}

/**
 * Lets alternative row renderers (e.g. the competition event/phase grouping)
 * participate in the collection's bulk selection without passing callbacks
 * across the Server/Client boundary.
 */
export const ModuleSelectionContext = createContext<ModuleSelection | null>(null);

export function useModuleSelection(): ModuleSelection | null {
  return useContext(ModuleSelectionContext);
}
