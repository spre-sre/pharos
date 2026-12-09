import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_PROJECTS,
  filterOptions,
  flattenRecentPipelineRuns,
  isAllProjects,
  isValidProjectSelection,
  namespaceToolMode,
} from "./namespace-scope.js";

describe("namespace-scope", () => {
  it("recognizes All Projects sentinel", () => {
    assert.equal(isAllProjects(ALL_PROJECTS), true);
    assert.equal(isAllProjects("team--app"), false);
  });

  it("blocks namespace-required tools in All Projects mode", () => {
    const m = namespaceToolMode(ALL_PROJECTS, "list_pods_in_namespace");
    assert.equal(m.ok, false);
    const ok = namespaceToolMode(ALL_PROJECTS, "search_resources_by_labels");
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.omitNamespace, true);
  });

  it("allows single namespace tools when project selected", () => {
    const m = namespaceToolMode("dno--pipeline", "list_pods_in_namespace");
    assert.equal(m.ok, true);
    if (m.ok) assert.equal(m.namespace, "dno--pipeline");
  });

  it("validates project selection against loaded list", () => {
    assert.equal(isValidProjectSelection(ALL_PROJECTS, ["a", "b"]), true);
    assert.equal(isValidProjectSelection("a", ["a", "b"]), true);
    assert.equal(isValidProjectSelection("missing", ["a"]), false);
  });

  it("flattens list_recent_pipeline_runs map", () => {
    const rows = flattenRecentPipelineRuns({
      ns1: [{ name: "pr1", status: "Failed" }],
      ns2: [{ name: "pr2", start_time: "2026-01-02" }],
    });
    assert.equal(rows.length, 2);
    assert.equal(rows[0]!.namespace, "ns2");
  });

  it("filters combobox options by query", () => {
    const opts = filterOptions(
      [
        { value: "a", label: "alpha" },
        { value: "b", label: "beta", description: "hub" },
      ],
      "hub",
    );
    assert.equal(opts.length, 1);
    assert.equal(opts[0]!.value, "b");
  });
});