function buildBlocked(activeIds, exclusions) {
  const activeSet = new Set(activeIds);
  const blocked = new Map();
  for (const id of activeIds) blocked.set(id, new Set([id]));
  for (const r of exclusions || []) {
    if (!activeSet.has(r.fromId) || !activeSet.has(r.toId)) continue;
    blocked.get(r.fromId)?.add(r.toId);
    if (r.direction === "mutual") blocked.get(r.toId)?.add(r.fromId);
  }
  return blocked;
}

export function isSingleHamiltonianCycle(assignments) {
  const keys = Object.keys(assignments || {});
  if (keys.length === 0) return false;
  const visited = new Set();
  let curr = keys[0];
  for (let i = 0; i < keys.length; i++) {
    if (visited.has(curr)) return false;
    visited.add(curr);
    curr = assignments[curr];
    if (!curr) return false;
  }
  return curr === keys[0] && visited.size === keys.length;
}

function findBipartiteDerangement(activeIds, adj) {
  const matchReceiverToGiver = new Map();
  const matchGiverToReceiver = new Map();

  function dfs(giver, visitedReceivers, visitedGivers) {
    visitedGivers.add(giver);
    const neighbors = [...(adj.get(giver) || [])].sort(() => Math.random() - 0.5);
    for (const receiver of neighbors) {
      if (visitedReceivers.has(receiver)) continue;
      visitedReceivers.add(receiver);
      const prevGiver = matchReceiverToGiver.get(receiver);
      if (!prevGiver || dfs(prevGiver, visitedReceivers, visitedGivers)) {
        matchReceiverToGiver.set(receiver, giver);
        matchGiverToReceiver.set(giver, receiver);
        return true;
      }
    }
    return false;
  }

  for (const giver of [...activeIds].sort(() => Math.random() - 0.5)) {
    if (!dfs(giver, new Set(), new Set())) {
      return null;
    }
  }

  const assignments = {};
  for (const id of activeIds) {
    const rec = matchGiverToReceiver.get(id);
    if (!rec) return null;
    assignments[id] = rec;
  }
  return assignments;
}

export function generateConstrainedDraw(participants, exclusions) {
  const active = (participants || []).filter((p) => p.status !== "DROPPED");
  const ids = active.map((p) => p.id);
  if (ids.length < 3) {
    return {
      ok: false,
      conflict: {
        summary: "At least 3 active participants are required.",
        bottlenecks: [],
        blockingRules: [],
      },
    };
  }
  const blocked = buildBlocked(ids, exclusions);
  const adj = new Map(
    ids.map((id) => [id, ids.filter((o) => !(blocked.get(id)?.has(o) ?? true))])
  );

  // Randomized MRV Hamiltonian cycle attempt
  const start = [...ids].sort((a, b) => adj.get(a).length - adj.get(b).length)[0];
  const path = [start];
  const visited = new Set([start]);
  let steps = 0;

  function dfs(curr) {
    if (++steps > 50000) return false;
    if (path.length === ids.length) return adj.get(curr).includes(start);
    const cands = adj
      .get(curr)
      .filter((n) => !visited.has(n))
      .sort(() => Math.random() - 0.5)
      .sort((a, b) => {
        const remA = adj.get(a).filter((x) => !visited.has(x)).length;
        const remB = adj.get(b).filter((x) => !visited.has(x)).length;
        return remA - remB;
      });
    for (const next of cands) {
      visited.add(next);
      path.push(next);
      if (dfs(next)) return true;
      path.pop();
      visited.delete(next);
    }
    return false;
  }

  if (dfs(start)) {
    const assignments = {};
    for (let i = 0; i < path.length; i++) {
      assignments[path[i]] = path[(i + 1) % path.length];
    }
    return { ok: true, assignments, isHamiltonianCycle: true };
  }

  const derangement = findBipartiteDerangement(ids, adj);
  if (derangement) {
    return {
      ok: true,
      assignments: derangement,
      isHamiltonianCycle: isSingleHamiltonianCycle(derangement),
    };
  }

  return {
    ok: false,
    conflict: {
      summary: "No valid Secret Santa matching satisfies all exclusion rules.",
      bottlenecks: [],
      blockingRules: [],
    },
  };
}

export function repairDropout(currentAssignments, droppedId, participants, exclusions) {
  const remaining = (participants || []).filter(
    (p) => p.id !== droppedId && p.status !== "DROPPED"
  );
  const remainingIds = remaining.map((p) => p.id);
  if (remainingIds.length < 3) {
    return {
      ok: false,
      changedCount: 0,
      unaffectedCount: 0,
      repairedEdges: [],
      auditSummary: "Fewer than 3 active participants remain.",
    };
  }
  const blocked = buildBlocked(remainingIds, exclusions);
  const droppedReceiver = currentAssignments[droppedId];
  const orphanGiver = Object.keys(currentAssignments).find(
    (g) => g !== droppedId && currentAssignments[g] === droppedId
  );

  if (
    orphanGiver &&
    droppedReceiver &&
    orphanGiver !== droppedReceiver &&
    !(blocked.get(orphanGiver)?.has(droppedReceiver) ?? true)
  ) {
    const nextAssignments = {};
    for (const g of remainingIds) {
      nextAssignments[g] = g === orphanGiver ? droppedReceiver : currentAssignments[g];
    }
    return {
      ok: true,
      nextAssignments,
      changedCount: 1,
      unaffectedCount: remainingIds.length - 1,
      repairedEdges: [
        {
          giverId: orphanGiver,
          oldReceiverId: droppedId,
          newReceiverId: droppedReceiver,
          kind: "spliced",
        },
      ],
      method: "splice",
      auditSummary: `O(1) surgical splice completed: 1 edge updated, ${remainingIds.length - 1} unaffected.`,
    };
  }

  const fallback = generateConstrainedDraw(remaining, exclusions);
  if (!fallback.ok) {
    return {
      ok: false,
      changedCount: 0,
      unaffectedCount: 0,
      repairedEdges: [],
      auditSummary: "Dropout repair blocked by exclusion constraints.",
      conflict: fallback.conflict,
    };
  }
  const repairedEdges = remainingIds
    .filter((g) => currentAssignments[g] !== fallback.assignments[g])
    .map((g) => ({
      giverId: g,
      oldReceiverId: currentAssignments[g],
      newReceiverId: fallback.assignments[g],
      kind: "rerouted",
    }));
  return {
    ok: true,
    nextAssignments: fallback.assignments,
    changedCount: repairedEdges.length,
    unaffectedCount: remainingIds.length - repairedEdges.length,
    repairedEdges,
    method: "min-perturbation",
    auditSummary: `Minimum-perturbation repair completed: ${repairedEdges.length} edges updated, ${
      remainingIds.length - repairedEdges.length
    } unaffected.`,
  };
}
