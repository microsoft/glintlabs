import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { Beaker20Regular } from "@fluentui/react-icons/svg/beaker";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import vm from "node:vm";
import { createRequire } from "node:module";
import { readerFile, readerSource, readerTelemetryConfig } from "./build-pages.mjs";

test("private staging emits root asset URLs while production retains its project prefix", () => {
  for (const [repository, expectedBase] of [
    ["microsoft/glintlabs_staging", ""],
    ["microsoft/glintlabs", "/glintlabs"],
    ["example/fork", "/glintlabs"],
  ]) {
    const result = spawnSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", `
      const { pagesBasePath, readerSource } = await import("./scripts/build-pages.mjs");
      console.log(JSON.stringify({
        base: pagesBasePath,
        css: readerSource('a{background:url("/figma/example.svg")}', "example.css"),
      }));
    `], {
      cwd: new URL("../", import.meta.url),
      env: { ...process.env, GITHUB_REPOSITORY: repository },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      base: expectedBase,
      css: `a{background:url("${expectedBase}/figma/example.svg")}`,
    }, repository);
  }
});

async function readerComponent(file, name, props) {
  const url = new URL(file, import.meta.url);
  const output = ts.transpileModule(await readFile(url, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const exports = {};
  const require = createRequire(url);
  vm.runInNewContext(output, { exports, require: id => id.endsWith(".module.css")
    ? { __esModule: true, default: new Proxy({}, { get: (_, key) => key }) } : require(id) });
  return renderToStaticMarkup(createElement(exports[name], props));
}

test("reader keeps editable Word tables at their exact shape without N/A padding", async () => {
  const block = {
    id: "table", type: "data-visual-source",
    tablePresentation: { headerRow: true, showTitle: false, tone: "blue" },
    data: { title: "Synthetic activity table", columns: ["Activity", "Gap"],
      rows: [{ id: "first", cells: ["Concrete change", "+18pp"] }, { id: "second", cells: ["Action plan", "+14pp"] }] },
  };
  const markup = await readerComponent("../src/report-system/report-table.tsx", "ReportTable", { block });
  assert.equal((markup.match(/scope="col"/g) ?? []).length, 2);
  assert.equal((markup.match(/<tr>/g) ?? []).length, 3);
  assert.match(markup, /scope="row">Concrete change/);
  assert.match(markup, /\+18pp/);
  assert.doesNotMatch(markup, /N\/A/);
  const noHeader = await readerComponent("../src/report-system/report-table.tsx", "ReportTable", {
    block: { ...block, tablePresentation: { ...block.tablePresentation, headerRow: false } },
  });
  assert.doesNotMatch(noHeader, /<thead/);
  assert.match(noHeader, /<td>Activity<\/td><td>Gap<\/td>/);
  const blankHeading = await readerComponent("../src/report-system/report-table.tsx", "ReportTable", {
    block: { ...block, data: { ...block.data, columns: ["", "Gap"] } },
  });
  assert.match(blankHeading, /<thead><tr><td><\/td><th scope="col">Gap<\/th>/);
  assert.doesNotMatch(blankHeading, /Column 1|<th[^>]*><\/th>/);
  const withNotes = await readerComponent("../src/report-system/report-table.tsx", "ReportTable", {
    block: { ...block, data: { ...block.data, sourceNote: "Source: Synthetic survey." },
      tablePresentation: { ...block.tablePresentation, note: "Illustrative comparison." } },
  });
  assert.match(withNotes, /<p><em>Illustrative comparison\.<\/em><\/p><p>Source: Synthetic survey\.<\/p>/);
  const titled = await readerComponent("../src/report-system/report-table.tsx", "ReportTable", {
    block: { ...block, tablePresentation: { ...block.tablePresentation, showTitle: true } },
  });
  assert.match(titled, /<h3 class="reportTableTitle">Synthetic activity table<\/h3><figure class="reportTableCard">/);
  assert.match(titled, /<caption class="visuallyHidden">Synthetic activity table<\/caption>/);
  assert.doesNotMatch(markup, /<h3/);
});

test("reader retains chart axes, plain columns, optional notes and exact evidence values", async () => {
  const block = {
    id: "columns", type: "grouped-column-comparison", title: "Synthetic manager actions", subtitle: "",
    sourceNote: "Generated source statement", source: { part: "word/document.xml", index: 0 },
    series: ["Favorable"], groups: [{ id: "two", label: "2 actions", values: [80] },
      { id: "three", label: "3 actions", values: [84.61538461538461] }],
    presentation: { title: "Synthetic manager actions", xAxisLabel: "Number of actions",
      yAxisLabel: "Favorability (%)", sourceNote: "", note: "Illustrative context", showDifference: true },
  };
  const before = structuredClone(block);
  const markup = await readerComponent("../src/visualization/comparison-charts.tsx", "ComparisonChart", { block });
  assert.match(markup, /data-axis="x">Number of actions/);
  assert.match(markup, /data-axis="y">Favorability \(%\)/);
  assert.match(markup, />80%<\/strong>/);
  assert.match(markup, />84.6%<\/strong>/);
  assert.match(markup, /<em>Illustrative context<\/em>/);
  assert.doesNotMatch(markup, /Generated source statement|data-series-key|minus|pp<\/strong>/);
  assert.deepEqual(block, before);
  const hidden = await readerComponent("../src/visualization/comparison-charts.tsx", "ComparisonChart", {
    block: { ...block, presentation: { ...block.presentation, showLegend: false } },
  });
  assert.match(markup, /<ul class="legend"/);
  assert.doesNotMatch(hidden, /<ul class="legend"/);
  assert.match(hidden, /aria-label="Favorable: 80%"/);
  assert.match(hidden, /<td>Favorable<\/td><td>80%<\/td>/);
  const withLabels = await readerComponent("../src/visualization/comparison-charts.tsx", "ComparisonChart", {
    block: { ...block, presentation: { ...block.presentation, categoryNotes: { two: "n = 64" } } },
  });
  assert.match(withLabels, /2\u00a0actions<span class="categoryNote">n = 64<\/span>/);
  const pair = { ...block, type: "grouped-bar-comparison", series: ["Favorable", "Unfavorable"],
    groups: [{ id: "pair", label: "Condition", values: [87, 39] }],
    presentation: { ...block.presentation, differenceLabel: "Worthwhile listening gap" } };
  const description = await readerComponent("../src/visualization/comparison-charts.tsx", "ComparisonChart", { block: pair });
  assert.match(description, /<strong>\+48pp<\/strong><span>Worthwhile listening gap<\/span>/);
});

test("analytics requires an explicit public-reader build flag and rejects ambiguous configuration", () => {
  for (const value of [undefined, "", "false"]) {
    assert.match(readerTelemetryConfig(value), /telemetryEnabled = false;/);
    assert.match(readerTelemetryConfig("false", value), /clarityEnabled = false;/);
  }
  assert.match(readerTelemetryConfig("true"), /telemetryEnabled = true;\nexport const clarityEnabled = false;/);
  assert.match(readerTelemetryConfig("false", "true"), /telemetryEnabled = false;\nexport const clarityEnabled = true;/);
  assert.match(readerTelemetryConfig("true", "true"), /telemetryEnabled = true;\nexport const clarityEnabled = true;/);
  assert.throws(() => readerTelemetryConfig("yes"), /must be true or false/);
  assert.throws(() => readerTelemetryConfig("true", "yes"), /GLINTLABS_PAGES_CLARITY must be true or false/);
});

test("browser icon uses the Fluent beaker and the requested gray-circle treatment", async () => {
  const icon = await readFile(new URL("../src/app/icon.svg", import.meta.url), "utf8");
  const beaker = renderToStaticMarkup(createElement(Beaker20Regular));
  assert.equal(icon.match(/\bd="([^"]+)"/)?.[1], beaker.match(/\bd="([^"]+)"/)?.[1]);
  assert.match(icon, /viewBox="0 0 26 26"/);
  assert.match(icon, /<circle cx="13" cy="13" r="13" fill="#f3f3f3"\s*\/>/);
  assert.match(icon, /transform="translate\(3 3\)" fill="#222"/);
});

test("favicon fallback contains PNG frames at standard browser tab sizes", async () => {
  const icon = await readFile(new URL("../src/app/favicon.ico", import.meta.url));
  assert.equal(icon.readUInt16LE(0), 0);
  assert.equal(icon.readUInt16LE(2), 1);
  assert.equal(icon.readUInt16LE(4), 3);
  for (const [index, size] of [16, 32, 48].entries()) {
    const entry = 6 + index * 16;
    assert.equal(icon[entry], size);
    assert.equal(icon[entry + 1], size);
    const length = icon.readUInt32LE(entry + 8);
    const offset = icon.readUInt32LE(entry + 12);
    assert.ok(offset >= 54 && offset + length <= icon.length);
    assert.equal(icon.subarray(offset, offset + 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(icon.readUInt32BE(offset + 16), size);
    assert.equal(icon.readUInt32BE(offset + 20), size);
  }
});

test("reader excludes every server/private route without excluding public reports", () => {
  for (const route of ["api/studio/approve/route.ts", "api/report-assets/id/file/route.ts", "studio/page.tsx",
    "reports/preview/id/page.tsx", "preview/id/page.tsx", "published/id/page.tsx",
    "launch-report-assets/slug/file/route.ts", "report-preview-assets/id/file/route.ts", "reports-assets/id/file/route.ts"]) {
    assert.equal(readerFile(path.join("src", "app", ...route.split("/"))), false, route);
  }
  assert.equal(readerFile(path.join("src", "middleware.ts")), false);
  assert.equal(readerFile(path.join("src", "app", "reports", "[slug]", "page.tsx")), true);
});

test("reader image adaptation preserves client directives, copy, links and dynamic image expressions", () => {
  const source = '"use client";\nexport default function Example(){return <><p>Unchanged "source" text.</p><a href="https://example.com">Source</a><img src={`/figma/${name}.svg`} alt="Original alt" /><Image src={block.dataUrl} /></>}';
  const output = readerSource(source, "example.tsx");
  assert(output.startsWith('"use client";'));
  assert.match(output, /pagesAssetPath\(`\/figma\/\$\{name\}\.svg`\)/);
  assert.match(output, /pagesAssetPath\(block.dataUrl\)/);
  assert.match(output, /href="https:\/\/example.com"/);
  assert.match(output, /Unchanged "source" text\./);
  const result = ts.transpileModule(output, { compilerOptions: { jsx: ts.JsxEmit.React } });
  assert(result.outputText);
});

test("reader prefixes only local CSS URLs and preserves encoded/external assets", () => {
  const source = 'a{background:url("/figma/a.svg")}b{background:url(/annual-report-2026/b.webp)}c{background:url(https://example.com/c.svg)}d{background:url(data:image/png;base64,AA==)}';
  const output = readerSource(source, "example.css", "/glintlabs");
  assert.match(output, /url\("\/glintlabs\/figma\/a\.svg"\)/);
  assert.match(output, /url\(\/glintlabs\/annual-report-2026\/b\.webp\)/);
  assert.match(output, /url\(https:\/\/example.com\/c\.svg\)/);
  assert.match(output, /url\(data:image\/png;base64,AA==\)/);
  assert.equal(readerSource(source, "example.css", ""), source);
});

test("reader normalizes the hero transition pathname under the Pages prefix", () => {
  const output = readerSource('export const from = window.location.pathname;', "hero-transition-link.tsx");
  assert.match(output, /pagesSitePath\(window.location.pathname\)/);
  const compiled = ts.transpileModule(output, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, window: { location: { pathname: "/glintlabs/" } },
    require: () => ({ pagesSitePath: value => value.slice("/glintlabs".length) }),
  });
  assert.equal(exports.from, "/");
});
