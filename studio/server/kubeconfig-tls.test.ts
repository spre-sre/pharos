import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { findClusterTlsForServer } from "./kubeconfig-tls.js";

const SERVER = "https://api.example.openshift.example.com:6443";
const CA_PEM = "-----BEGIN CERTIFICATE-----\nMIIBkTCB+wIJAKHBfpE\n-----END CERTIFICATE-----\n";

describe("kubeconfig-tls", () => {
  let dir = "";
  let prevKubeconfig: string | undefined;

  before(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "studio-kube-"));
    prevKubeconfig = process.env.KUBECONFIG;
    const kubePath = path.join(dir, "config");
    await writeFile(
      kubePath,
      `apiVersion: v1
kind: Config
clusters:
- name: api-example
  cluster:
    server: ${SERVER}
    certificate-authority-data: ${Buffer.from(CA_PEM).toString("base64")}
contexts: []
users: []
`,
      "utf8",
    );
    process.env.KUBECONFIG = kubePath;
  });

  after(() => {
    if (prevKubeconfig === undefined) delete process.env.KUBECONFIG;
    else process.env.KUBECONFIG = prevKubeconfig;
  });

  it("finds certificate-authority-data by normalized server URL", async () => {
    const tls = await findClusterTlsForServer(SERVER);
    assert.ok(tls?.certificateAuthorityData);
    assert.equal(
      Buffer.from(tls.certificateAuthorityData, "base64").toString("utf8"),
      CA_PEM,
    );
  });
});