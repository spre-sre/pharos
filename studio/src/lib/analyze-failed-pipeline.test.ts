import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { buildRcaInvestigationReport } from "./analyze-failed-pipeline.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const goldenPath = path.resolve(
  here,
  "../../../tests/characterization/golden/analyze_failed_pipeline.json",
);

describe("buildRcaInvestigationReport", () => {
  it("maps golden analyze_failed_pipeline without fabricating fields", async () => {
    const golden = JSON.parse(await readFile(goldenPath, "utf8"));
    const report = buildRcaInvestigationReport(golden);

    assert.equal(report.pipelineName, "build");
    assert.equal(report.pipelineStatus, "Failed");
    assert.equal(report.failedTaskCount, 1);
    assert.equal(report.failedTaskRuns.length, 1);
    assert.ok(report.probableRootCause?.includes("Network"));
    assert.ok(report.recommendedActions.length >= 1);

    const confirmed = report.findings.filter((f) => f.bucket === "confirmed");
    assert.ok(confirmed.some((f) => f.title.includes("Failed step")));
    assert.ok(confirmed.some((f) => f.title.includes("Failed TaskRun")));

    const potential = report.findings.filter((f) => f.bucket === "potential");
    assert.ok(potential.some((f) => f.title.includes("Probable root cause")));
  });

  it("classifies undetermined causes", () => {
    const report = buildRcaInvestigationReport({
      pipeline_status: "Failed",
      failed_tasks: [{ task_run: "tr-1", status: "Failed" }],
      probable_root_cause: "Indeterminate - multiple potential causes",
    });
    assert.ok(report.findings.some((f) => f.bucket === "undetermined"));
  });
});