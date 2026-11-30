"use client";

import { useEffect, useRef } from "react";
import type { ReportBlock } from "../manifest/report-manifest.ts";
import { fitTableHeadings } from "./fit-table-headings.ts";
import styles from "./report-renderer.module.css";

type TableBlock = Extract<ReportBlock, { type: "data-visual-source" }>;

export function ReportTable({ block }: { block: TableBlock }) {
  const { data } = block;
  const presentation = block.tablePresentation;
  const headerRow = presentation?.headerRow ?? true;
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !headerRow) return;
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
  }, [data.columns, headerRow]);
  return <div className={styles.reportTable} data-table-tone={presentation?.tone ?? "blue"}>
    {presentation?.showTitle ? <h3 className={styles.reportTableTitle}>{data.title}</h3> : null}
    <figure className={styles.reportTableCard}>
    <div ref={scrollerRef} className={styles.accessibleDataScroller} role="region" aria-label={data.title} tabIndex={0}>
      <table>
        <caption className={styles.visuallyHidden}>{data.title}</caption>
        {headerRow ? <thead><tr>{data.columns.map((column, index) =>
          column.trim() ? <th key={index} scope="col">{column}</th> : <td key={index}>{column}</td>)}</tr></thead> : null}
        <tbody>
          {!headerRow ? <tr>{data.columns.map((column, index) => <td key={index}>{column}</td>)}</tr> : null}
          {data.rows.map(row => <tr key={row.id}>{row.cells.map((cell, index) =>
            index === 0 && headerRow && cell.trim() ? <th key={index} scope="row">{cell}</th> : <td key={index}>{cell}</td>
          )}</tr>)}
        </tbody>
      </table>
    </div>
    {presentation?.note?.trim() || data.sourceNote ? <figcaption>
      {presentation?.note?.trim() ? <p><em>{presentation.note}</em></p> : null}
      {data.sourceNote ? <p>{data.sourceNote}</p> : null}
    </figcaption> : null}
    </figure>
  </div>;
}
