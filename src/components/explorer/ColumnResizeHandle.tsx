import { useCallback, useRef, useState } from "react";
import { useResizeHandle } from "../../hooks/use-resize-handle";
import type { ExplorerColumnKey } from "../../stores/explorer-columns-store";

interface ColumnResizeHandleProps {
  column: ExplorerColumnKey;
  width: number;
  min: number;
  max: number;
  label: string;
  testId: string;
  onResize: (column: ExplorerColumnKey, nextWidth: number) => void;
  onReset: (column: ExplorerColumnKey) => void;
}

/** Vertical drag handle placed on the right border of an explorer table header cell. */
export function ColumnResizeHandle({
  column,
  width,
  min,
  max,
  label,
  testId,
  onResize,
  onReset,
}: ColumnResizeHandleProps) {
  const [dragging, setDragging] = useState(false);
  const rawWidthRef = useRef(width);

  const handleDelta = useCallback(
    (delta: number) => {
      rawWidthRef.current += delta;
      onResize(column, rawWidthRef.current);
    },
    [column, onResize],
  );

  const handleEnd = useCallback(() => setDragging(false), []);

  const resizeHandle = useResizeHandle({
    direction: "horizontal",
    onResize: handleDelta,
    onResizeEnd: handleEnd,
  });

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.detail >= 2) {
        e.preventDefault();
        e.stopPropagation();
        onReset(column);
        return;
      }
      rawWidthRef.current = width;
      setDragging(true);
      resizeHandle.onMouseDown(e);
    },
    [column, width, onReset, resizeHandle],
  );

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      data-testid={testId}
      onMouseDown={handleMouseDown}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onReset(column);
      }}
      className="group/resize absolute top-0 bottom-0 -right-2.5 w-3 z-10 cursor-col-resize flex items-center justify-center"
    >
      <span
        aria-hidden="true"
        className={[
          "w-px transition-[background-color,height] duration-[var(--duration-fast)]",
          dragging
            ? "h-full bg-accent"
            : "h-3.5 bg-border/70 group-hover/resize:h-full group-hover/resize:bg-accent",
        ].join(" ")}
      />
    </div>
  );
}
