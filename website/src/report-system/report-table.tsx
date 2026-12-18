"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { ReportBlock } from "../manifest/report-manifest.ts";
import { fitTableHeadings } from "./fit-table-headings.ts";
import styles from "./report-renderer.module.css";

type TableBlock = Extract<ReportBlock, { type: "data-visual-source" }>;

export function ReportTable({ block, footer }: { block: TableBlock; footer?: ReactNode }) {
  const { data } = block;
  const presentation = block.tablePresentation;
  const headerRow = presentation?.headerRow ?? true;
  const columnGroups = presentation?.columnGroups;
  let start = 0;
  const groups = columnGroups?.map(group => {
    const result = { ...group, start };
    start += group.span;
    return result;
  });
  const groupStarts = new Set(groups?.slice(1).map(group => group.start));
  const highlighted = (rowId: string, column: number) =>
    presentation?.highlightedCells?.some(cell => cell.rowId === rowId && cell.column === column) || undefined;
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !headerRow || columnGroups) return;
    let active = true;
    let previousWidth: number | undefined;
    const fitHeadings = () => { if (active) fitTableHeadings(scroller); };
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === previousWidth) return;
      previousWidth = entry.contentRect.width;
      fitHeadings();
    });
    observer.observe(scroller);
    fitHeadings();
    void scroller.ownerDocument.fonts.ready.then(fitHeadings);
    return () => { active = false; observer.disconnect(); delete scroller.dataset.fitHeadings; };
  }, [data.columns, headerRow, columnGroups]);
  return <div className={styles.reportTable} data-table-tone={presentation?.tone ?? "blue"}
    data-grouped-headings={groups ? "true" : undefined}>
    {presentation?.showTitle ? <h3 className={styles.reportTableTitle}>{data.title}</h3> : null}
    <figure className={styles.reportTableCard}>
    <div ref={scrollerRef} className={styles.accessibleDataScroller} role="region" aria-label={data.title} tabIndex={0}>
      <table>
        <caption className={styles.visuallyHidden}>{data.title}</caption>
        {groups?.map(group => <colgroup key={group.start}>
          {data.columns.slice(group.start, group.start + group.span).map((_, index) => <col key={index} />)}
        </colgroup>)}
        {groups ? <thead>
          <tr>{groups.map(group => group.span === 1 ? <td key={group.start} aria-hidden="true" />
            : <th key={group.start} colSpan={group.span} scope="colgroup"
              data-group-start={groupStarts.has(group.start) || undefined}>{group.label}</th>)}</tr>
          <tr>{groups.flatMap(group => group.span === 1
            ? <th key={group.start} scope="col" data-group-start={groupStarts.has(group.start) || undefined}>{group.label}</th>
            : data.columns.slice(group.start, group.start + group.span).map((column, index) =>
              <th key={group.start + index} scope="col"
                data-group-start={index === 0 || undefined}>{column.slice(group.label.length + 2)}</th>))}</tr>
        </thead> : headerRow ? <thead><tr>{data.columns.map((column, index) =>
          column.trim() ? <th key={index} scope="col">{column}</th> : <td key={index}>{column}</td>)}</tr></thead> : null}
        <tbody>
          {!headerRow ? <tr>{data.columns.map((column, index) => <td key={index}>{column}</td>)}</tr> : null}
          {data.rows.map(row => <tr key={row.id}>{row.cells.map((cell, index) =>
            index === 0 && headerRow && cell.trim() ? <th key={index} scope="row" data-cell-highlighted={highlighted(row.id, index)}>{cell}</th>
              : <td key={index} data-group-start={groupStarts.has(index) || undefined}
                data-cell-highlighted={highlighted(row.id, index)}>{cell}</td>
          )}</tr>)}
        </tbody>
      </table>
    </div>
    {presentation?.note?.trim() || data.sourceNote ? <figcaption>
      {presentation?.note?.trim() ? <p><em>{presentation.note}</em></p> : null}
      {data.sourceNote ? <p>{data.sourceNote}</p> : null}
    </figcaption> : null}
    {footer}
    </figure>
  </div>;
}
