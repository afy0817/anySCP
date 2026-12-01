import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, fireEvent, screen } from "@testing-library/react";
import { ExplorerFileTable } from "./ExplorerFileTable";
import { createSftpProvider } from "../../providers/sftp-provider";
import { createLocalProvider } from "../../providers/local-provider";
import { createS3Provider } from "../../providers/s3-provider";
import {
  EXPLORER_COLUMN_BOUNDS,
  resetExplorerColumnsStore,
} from "../../stores/explorer-columns-store";
import type { ExplorerEntry, FileSystemProvider } from "../../types/explorer";

const ENTRY: ExplorerEntry = {
  name: "very-long-deployment-config-name.yaml",
  id: "/home/very-long-deployment-config-name.yaml",
  entryType: "File",
  size: 2048,
  modified: 1_761_122_880,
  permissionsDisplay: "rw-r--r--",
  permissions: 0o644,
  isSymlink: false,
  storageClass: "STANDARD",
};

function renderTable(
  provider: FileSystemProvider,
  options: { testIdPrefix?: string; onSortChange?: () => void } = {},
) {
  return render(
    <ExplorerFileTable
      provider={provider}
      entries={[ENTRY]}
      sortBy="name"
      sortAsc
      onSortChange={options.onSortChange ?? (() => {})}
      clipboard={null}
      onSetClipboard={() => {}}
      onNavigate={() => {}}
      onDownload={() => {}}
      onDelete={async () => {}}
      testIdPrefix={options.testIdPrefix}
      currentPath="/home"
      loading={false}
    />,
  );
}

function dragHandle(handle: HTMLElement, deltas: number[]) {
  let x = 200;
  fireEvent.mouseDown(handle, { clientX: x });
  for (const delta of deltas) {
    x += delta;
    fireEvent.mouseMove(document, { clientX: x });
  }
  fireEvent.mouseUp(document, { clientX: x });
}

describe("ExplorerFileTable — column resizing", () => {
  beforeEach(() => {
    localStorage.clear();
    resetExplorerColumnsStore();
  });

  it("resizes a column by dragging its handle and updates both header and row cells", () => {
    const onSortChange = vi.fn();
    renderTable(createSftpProvider("s1"), { onSortChange });

    const handle = screen.getByTestId("explorer-resize-modified");
    expect(handle).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.modified.default),
    );

    dragHandle(handle, [45]);

    const expected = EXPLORER_COLUMN_BOUNDS.modified.default + 45;
    expect(handle).toHaveAttribute("aria-valuenow", String(expected));
    expect(handle.parentElement).toHaveStyle({ width: `${expected}px` });

    const row = screen.getByTestId(`explorer-entry-${ENTRY.name}`);
    const cells = row.querySelectorAll(":scope > span");
    // [0]=icon, [1]=name, [2]=size, [3]=modified, [4]=permissions
    expect(cells[3]).toHaveStyle({ width: `${expected}px` });
    expect(onSortChange).not.toHaveBeenCalled();
  });

  it("clamps width within min/max bounds without losing cursor alignment past the clamp", () => {
    renderTable(createSftpProvider("s1"));
    const handle = screen.getByTestId("explorer-resize-size");

    // Drag well past the minimum, then move slightly back — width must stay
    // pinned at min until the pointer returns past the min edge.
    dragHandle(handle, [-200, 30]);
    expect(handle).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.size.min),
    );

    // Drag past the maximum.
    dragHandle(handle, [1000]);
    expect(handle).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.size.max),
    );
  });

  it("resets a column to its default width on double-click without triggering sort", () => {
    const onSortChange = vi.fn();
    renderTable(createSftpProvider("s1"), { onSortChange });

    const handle = screen.getByTestId("explorer-resize-name");
    dragHandle(handle, [120]);
    expect(handle).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.name.default + 120),
    );

    // Real browser double-click sequence: first mousedown mounts the resize
    // overlay so browsers suppress dblclick; the second mousedown carries detail=2.
    fireEvent.mouseDown(handle, { clientX: 200, detail: 1 });
    fireEvent.mouseUp(document, { clientX: 200 });
    fireEvent.mouseDown(handle, { clientX: 200, detail: 2 });
    fireEvent.mouseUp(document, { clientX: 200 });
    expect(handle).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.name.default),
    );

    // Programmatic dblclick event also resets.
    dragHandle(handle, [80]);
    fireEvent.doubleClick(handle);
    expect(handle).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.name.default),
    );
    expect(onSortChange).not.toHaveBeenCalled();
  });

  it("persists column widths separately for local, sftp, and s3 scopes", () => {
    const sftp = renderTable(createSftpProvider("s1"));
    dragHandle(screen.getByTestId("explorer-resize-name"), [80]);
    sftp.unmount();

    const local = renderTable(createLocalProvider("/"), {
      testIdPrefix: "local",
    });
    // Local scope has no last column and retains its own default width.
    expect(screen.queryByTestId("local-resize-last")).toBeNull();
    expect(screen.getByTestId("local-resize-name")).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.name.default),
    );
    dragHandle(screen.getByTestId("local-resize-name"), [-40]);
    local.unmount();

    const s3 = renderTable(createS3Provider("s3-1", "bucket"), {
      testIdPrefix: "s3",
    });
    expect(screen.getByTestId("s3-resize-last")).toBeInTheDocument();
    expect(screen.getByTestId("s3-resize-name")).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.name.default),
    );
    dragHandle(screen.getByTestId("s3-resize-last"), [50]);
    s3.unmount();

    // Reload from localStorage as on a fresh app launch.
    resetExplorerColumnsStore();

    const sftpReloaded = renderTable(createSftpProvider("s2"));
    expect(screen.getByTestId("explorer-resize-name")).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.name.default + 80),
    );
    sftpReloaded.unmount();

    const localReloaded = renderTable(createLocalProvider("/"), {
      testIdPrefix: "local",
    });
    expect(screen.getByTestId("local-resize-name")).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.name.default - 40),
    );
    localReloaded.unmount();

    const s3Reloaded = renderTable(createS3Provider("s3-2", "bucket"), {
      testIdPrefix: "s3",
    });
    expect(screen.getByTestId("s3-resize-last")).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.last.default + 50),
    );
    s3Reloaded.unmount();
  });

  it("falls back safely when stored widths are corrupted or out of range", () => {
    localStorage.setItem("anyscp.explorer.columns.sftp", "{broken");
    localStorage.setItem(
      "anyscp.explorer.columns.local",
      JSON.stringify({ name: 99999, size: -5, modified: "bad" }),
    );
    resetExplorerColumnsStore();

    const sftp = renderTable(createSftpProvider("s1"));
    expect(screen.getByTestId("explorer-resize-name")).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.name.default),
    );
    sftp.unmount();

    renderTable(createLocalProvider("/"), { testIdPrefix: "local" });
    expect(screen.getByTestId("local-resize-name")).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.name.max),
    );
    expect(screen.getByTestId("local-resize-size")).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.size.min),
    );
    expect(screen.getByTestId("local-resize-modified")).toHaveAttribute(
      "aria-valuenow",
      String(EXPLORER_COLUMN_BOUNDS.modified.default),
    );
  });
});
