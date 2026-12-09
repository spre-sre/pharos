import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildClusterGroups,
  clusterGroupId,
  normalizeServerUrl,
} from "./cluster-groups.js";

const EXAMPLE_SERVER = "https://api.example.openshift.example.com:6443";
const EXAMPLE_CLUSTER = "api-example-openshift-example-com:6443";
const USER = "demo-user/api-example-openshift-example-com:6443";

describe("cluster-groups", () => {
  it("normalizeServerUrl lowercases host and preserves distinct endpoints", () => {
    assert.equal(
      normalizeServerUrl("https://API.Foo.Com:6443/"),
      normalizeServerUrl("https://api.foo.com:6443"),
    );
    assert.notEqual(
      normalizeServerUrl("https://api.foo.com:6443"),
      normalizeServerUrl("https://192.168.1.1:6443"),
    );
  });

  it("groups multiple OpenShift contexts on the same API server", () => {
    const nsContexts = [
      "team--pipeline",
      "team--config",
      "team--argocd",
      "team--jenkins",
    ].map(
      (ns) =>
        ({
          name: `${ns}/${EXAMPLE_CLUSTER}/${USER.split("/")[0]}`,
          cluster: EXAMPLE_CLUSTER,
          user: USER,
        }) as const,
    );

    const k8sSources = nsContexts.map((c) => ({
      name: c.name,
      adapter: "kubernetes",
      capabilities: [],
      state: "configured",
      connection: "unconnected",
    }));

    const groups = buildClusterGroups({
      kubeClusters: [{ name: EXAMPLE_CLUSTER, server: EXAMPLE_SERVER }],
      kubeContexts: nsContexts,
      currentContext: undefined,
      k8sSources,
      defaultK8sName: "kubernetes",
      studioClusters: [],
    });

    assert.equal(groups.length, 1);
    assert.equal(groups[0]!.contextCount, 4);
    assert.equal(groups[0]!.serverNormalized, normalizeServerUrl(EXAMPLE_SERVER));
  });

  it("keeps distinct users on the same server as separate clusters", () => {
    const groups = buildClusterGroups({
      kubeClusters: [{ name: EXAMPLE_CLUSTER, server: EXAMPLE_SERVER }],
      kubeContexts: [
        { name: "ctx-a", cluster: EXAMPLE_CLUSTER, user: "user-a" },
        { name: "ctx-b", cluster: EXAMPLE_CLUSTER, user: "user-b" },
      ],
      k8sSources: [],
      defaultK8sName: "kubernetes",
      studioClusters: [],
    });
    assert.equal(groups.length, 2);
    assert.notEqual(groups[0]!.id, groups[1]!.id);
  });

  it("uses empty routingSource for current kube context", () => {
    const current = `team--pipeline/${EXAMPLE_CLUSTER}/demo-user`;
    const groups = buildClusterGroups({
      kubeClusters: [{ name: EXAMPLE_CLUSTER, server: EXAMPLE_SERVER }],
      kubeContexts: [
        { name: current, cluster: EXAMPLE_CLUSTER, user: USER, namespace: "team--pipeline" },
        {
          name: `team--config/${EXAMPLE_CLUSTER}/demo-user`,
          cluster: EXAMPLE_CLUSTER,
          user: USER,
          namespace: "team--config",
        },
      ],
      currentContext: current,
      k8sSources: [
        {
          name: "kubernetes",
          adapter: "kubernetes",
          capabilities: [],
          state: "configured",
          connection: "unconnected",
        },
      ],
      defaultK8sName: "kubernetes",
      studioClusters: [],
    });
    assert.equal(groups.length, 1);
    assert.equal(groups[0]!.routingSource, "");
    assert.equal(groups[0]!.currentKubeContext, current);
  });

  it("stable clusterGroupId for same server and user", () => {
    const a = clusterGroupId(normalizeServerUrl(EXAMPLE_SERVER), USER);
    const b = clusterGroupId(normalizeServerUrl(EXAMPLE_SERVER), USER);
    assert.equal(a, b);
  });
});