# Ancestry Atlas maintenance contract

## Mandatory canonical roster verification (2026-11-29, T27)

The canonical file `atlas-canonical-family-data.js` is executable initialization code, not a single static JSON snapshot. Its initial DATA literal has 108 nodes and 110 parent edges at T26; later initialization blocks add and reconcile records. The validated, initialized graph at T26 has **121 persons, 125 parent links, 5 unions, and 8 research links**. Do not interpret the initial literal's counts as missing people or lost links, and never add or remove records to force a count.

For every synchronization tranche, read the current committed file in full and run its existing initialization and validation before editing, and repeat on the exact committed file after editing. For a content-only tranche, compare complete initialized node IDs, parent edges (including confidence and provenance), unions and research links before and after; they must be unchanged. Counts alone are insufficient. If initialization fails or the graph differs unexpectedly, stop the write and investigate; do not overwrite a concurrent change. Use the current blob SHA for writes. A deliberate source-supported graph change requires separate authorization and verification.

From the repository root, run this read-only check using Node.js:

```sh
node - <<'NODE'
const fs = require('node:fs');
const vm = require('node:vm');
const sandbox = { window: {} };
vm.runInNewContext(
  fs.readFileSync('atlas-canonical-family-data.js', 'utf8'),
  sandbox, { timeout: 5000 }
);
const graph = sandbox.window.AtlasCanonicalGraph;
if (!graph || typeof graph.read !== 'function') throw Error('Canonical graph missing');
const data = graph.read();
const counts = {
  persons: data.nodes.length,
  parents: data.edges.length,
  unions: (data.unions || []).length,
  researchLinks: (data.researchLinks || []).length
};
for (const key of Object.keys(counts)) {
  if (counts[key] !== graph.stats[key]) throw Error('Count mismatch: ' + key);
}
console.log(JSON.stringify(counts, null, 2));
NODE
```

Use the same initialized graph for evidence counts and gap analysis. In a tool environment without Node.js, use an equivalent isolated execution of the complete trusted repository file with an empty window object, not a substring parse. For comparisons, retain complete initialized graph snapshots and check identities and links, not just totals. Never run arbitrary external or unreviewed code.

Report repository/runtime validation separately from deployed browser rendering. Keep original file transfer, evidence mapping, person audits and overall synchronization metrics distinct. Do not alter approved biographies, stories, interface, relationships or private-media permissions during content-only sync. Preserve the photo limit and existing media restrictions. This correction supersedes the apparent 108/110 roster discrepancy in the T26 handoff; it was a counting-method error, not missing data. No graph repair was required.
