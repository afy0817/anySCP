import { create } from "zustand";
import type { FileSystemProvider } from "../types/explorer";

export type ExplorerColumnKey = "name" | "size" | "modified" | "last";
export type ExplorerColumnScope = FileSystemProvider["type"];
export type ExplorerColumnWidths = Record<ExplorerColumnKey, number>;

export const EXPLORER_COLUMN_BOUNDS: Record<
  ExplorerColumnKey,
  { default: number; min: number; max: number }
> = {
  name: { default: 260, min: 100, max: 1200 },
  size: { default: 80, min: 56, max: 300 },
  modified: { default: 200, min: 100, max: 400 },
  last: { default: 96, min: 64, max: 360 },
};

const STORAGE_PREFIX = "anyscp.explorer.columns.";
const COLUMN_KEYS: ExplorerColumnKey[] = ["name", "size", "modified", "last"];

export function defaultColumnWidths(): ExplorerColumnWidths {
  return {
    name: EXPLORER_COLUMN_BOUNDS.name.default,
    size: EXPLORER_COLUMN_BOUNDS.size.default,
    modified: EXPLORER_COLUMN_BOUNDS.modified.default,
    last: EXPLORER_COLUMN_BOUNDS.last.default,
  };
}

export function clampColumnWidth(column: ExplorerColumnKey, width: number): number {
  const { default: fallback, min, max } = EXPLORER_COLUMN_BOUNDS[column];
  if (!Number.isFinite(width)) return fallback;
  return Math.round(Math.min(max, Math.max(min, width)));
}

function readScopeWidths(scope: ExplorerColumnScope): ExplorerColumnWidths {
  const defaults = defaultColumnWidths();
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${scope}`);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return defaults;
    const record = parsed as Record<string, unknown>;
    const result = { ...defaults };
    for (const key of COLUMN_KEYS) {
      const value = record[key];
      if (typeof value === "number" && Number.isFinite(value)) {
        result[key] = clampColumnWidth(key, value);
      }
    }
    return result;
  } catch {
    return defaults;
  }
}

function writeScopeWidths(scope: ExplorerColumnScope, widths: ExplorerColumnWidths): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${scope}`, JSON.stringify(widths));
  } catch {
    // Storage unavailable — keep widths in memory for the current session.
  }
}

function loadAllScopes(): Record<ExplorerColumnScope, ExplorerColumnWidths> {
  return {
    local: readScopeWidths("local"),
    sftp: readScopeWidths("sftp"),
    s3: readScopeWidths("s3"),
  };
}

interface ExplorerColumnsState {
  widthsByScope: Record<ExplorerColumnScope, ExplorerColumnWidths>;
  setColumnWidth: (
    scope: ExplorerColumnScope,
    column: ExplorerColumnKey,
    width: number,
  ) => void;
  resetColumnWidth: (
    scope: ExplorerColumnScope,
    column: ExplorerColumnKey,
  ) => void;
}

export const useExplorerColumnsStore = create<ExplorerColumnsState>((set) => ({
  widthsByScope: loadAllScopes(),

  setColumnWidth: (scope, column, width) => {
    const clamped = clampColumnWidth(column, width);
    set((state) => {
      const current = state.widthsByScope[scope];
      if (current[column] === clamped) return state;
      const nextScope = { ...current, [column]: clamped };
      writeScopeWidths(scope, nextScope);
      return {
        widthsByScope: { ...state.widthsByScope, [scope]: nextScope },
      };
    });
  },

  resetColumnWidth: (scope, column) => {
    const fallback = EXPLORER_COLUMN_BOUNDS[column].default;
    set((state) => {
      const current = state.widthsByScope[scope];
      if (current[column] === fallback) return state;
      const nextScope = { ...current, [column]: fallback };
      writeScopeWidths(scope, nextScope);
      return {
        widthsByScope: { ...state.widthsByScope, [scope]: nextScope },
      };
    });
  },
}));

/** Test hook: reload persisted column widths from localStorage. */
export function resetExplorerColumnsStore(): void {
  useExplorerColumnsStore.setState({ widthsByScope: loadAllScopes() });
}
