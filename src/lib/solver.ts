import type {
  AssignmentMap,
  ConflictBottleneck,
  ConflictReport,
  ConflictRuleSummary,
  DrawResult,
  ExclusionDirection,
  ExclusionRule,
  FeasibilityDiagnostics,
  Participant,
  RepairEdge,
  RepairResult,
} from "./types";

function getActiveParticipants(participants: Participant[]): Participant[] {
  return participants.filter((p) => p.status !== "DROPPED");
}

function buildBlockedMap(
  activeIds: string[],
  exclusions: ExclusionRule[]
): Map<string, Set<string>> {
  const activeSet = new Set(activeIds);
  const blocked = new Map<string, Set<string>>();
  for (const id of activeIds) {
    blocked.set(id, new Set([id]));
  }

  for (const rule of exclusions) {
    if (!activeSet.has(rule.fromId) || !activeSet.has(rule.toId)) continue;
    blocked.get(rule.fromId)?.add(rule.toId);
    if (rule.direction === "mutual") {
      blocked.get(rule.toId)?.add(rule.fromId);
    }
  }

  return blocked;
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function isSingleHamiltonianCycle(assignments: AssignmentMap): boolean {
  const keys = Object.keys(assignments);
  if (keys.length === 0) return false;
  const visited = new Set<string>();
  let curr = keys[0];
  for (let i = 0; i < keys.length; i++) {
    if (visited.has(curr)) return false;
    visited.add(curr);
    curr = assignments[curr];
    if (!curr) return false;
  }
  return curr === keys[0] && visited.size === keys.length;
}

function findHamiltonianCycle(
  activeIds: string[],
  adj: Map<string, string[]>,
  rng: () => number
): AssignmentMap | null {
  const n = activeIds.length;
  if (n < 3) return null;

  // Start at the node with the fewest valid outgoing edges to prune quickly
  const sortedByDegree = [...activeIds].sort(
    (a, b) => (adj.get(a)?.length ?? 0) - (adj.get(b)?.length ?? 0)
  );
  const start = sortedByDegree[0];
  const path: string[] = [start];
  const visited = new Set<string>([start]);
  let steps = 0;
  const MAX_STEPS = 60000;

  // Randomized candidate ordering per node
  const randomizedAdj = new Map<string, string[]>();
  for (const id of activeIds) {
    randomizedAdj.set(id, shuffleInPlace([...(adj.get(id) ?? [])], rng));
  }

  const startSet = new Set(activeIds);
  const inAdj = new Map<string, string[]>();
  for (const id of activeIds) inAdj.set(id, []);
  for (const u of activeIds) {
    for (const v of adj.get(u) ?? []) {
      if (startSet.has(v)) inAdj.get(v)?.push(u);
    }
  }

  function backtrack(current: string): boolean {
    if (++steps > MAX_STEPS) return false;
    if (path.length === n) {
      return (adj.get(current) ?? []).includes(start);
    }

    const candidates = (randomizedAdj.get(current) ?? []).filter(
      (next) => !visited.has(next)
    );
    if (candidates.length === 0) return false;

    // MRV heuristic: visit nodes with fewest remaining unvisited exits first
    candidates.sort((a, b) => {
      const remA = (adj.get(a) ?? []).filter((x) => !visited.has(x)).length;
      const remB = (adj.get(b) ?? []).filter((x) => !visited.has(x)).length;
      return remA - remB;
    });

    for (const next of candidates) {
      visited.add(next);
      path.push(next);

      // Forward check: every unvisited node except `next` must still have an unvisited or start exit,
      // and `start` must still have at least one unvisited predecessor if path < n
      let pruned = false;
      if (path.length < n) {
        const startHasUnvisitedPred = (inAdj.get(start) ?? []).some(
          (p) => !visited.has(p)
        );
        if (!startHasUnvisitedPred) {
          pruned = true;
        }
      }

      if (!pruned && backtrack(next)) {
        return true;
      }

      path.pop();
      visited.delete(next);
      if (steps > MAX_STEPS) return false;
    }

    return false;
  }

  if (!backtrack(start)) return null;

  const assignments: AssignmentMap = {};
  for (let i = 0; i < path.length; i++) {
    assignments[path[i]] = path[(i + 1) % path.length];
  }
  return assignments;
}

function findBipartiteDerangement(
  activeIds: string[],
  adj: Map<string, string[]>,
  rng: () => number
): { assignments: AssignmentMap | null; hallSet: string[] } {
  const giverOrder = shuffleInPlace([...activeIds], rng);
  const randomizedAdj = new Map<string, string[]>();
  for (const id of activeIds) {
    randomizedAdj.set(id, shuffleInPlace([...(adj.get(id) ?? [])], rng));
  }

  const matchReceiverToGiver = new Map<string, string>();
  const matchGiverToReceiver = new Map<string, string>();

  function dfs(
    giver: string,
    visitedReceivers: Set<string>,
    visitedGivers: Set<string>
  ): boolean {
    visitedGivers.add(giver);
    for (const receiver of randomizedAdj.get(giver) ?? []) {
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

  let failedGiver: string | null = null;
  for (const giver of giverOrder) {
    const visitedReceivers = new Set<string>();
    const visitedGivers = new Set<string>();
    if (!dfs(giver, visitedReceivers, visitedGivers)) {
      failedGiver = giver;
      // The alternating tree from failedGiver gives a mathematical Hall witness S = visitedGivers
      return {
        assignments: null,
        hallSet: Array.from(visitedGivers),
      };
    }
  }

  if (failedGiver || matchGiverToReceiver.size !== activeIds.length) {
    return { assignments: null, hallSet: activeIds };
  }

  const assignments: AssignmentMap = {};
  for (const id of activeIds) {
    const rec = matchGiverToReceiver.get(id);
    if (!rec) return { assignments: null, hallSet: [id] };
    assignments[id] = rec;
  }
  return { assignments, hallSet: [] };
}

function buildConflictReport(
  activeParticipants: Participant[],
  exclusions: ExclusionRule[],
  adj: Map<string, string[]>,
  hallSet: string[]
): ConflictReport {
  const byId = new Map(activeParticipants.map((p) => [p.id, p]));
  const inCount = new Map<string, number>();
  for (const p of activeParticipants) inCount.set(p.id, 0);
  for (const p of activeParticipants) {
    for (const target of adj.get(p.id) ?? []) {
      inCount.set(target, (inCount.get(target) ?? 0) + 1);
    }
  }

  if (activeParticipants.length < 3) {
    return {
      summary: `At least 3 active participants are required for a Secret Santa draw (currently ${activeParticipants.length}).`,
      bottlenecks: activeParticipants.map((p) => ({
        participantId: p.id,
        participantName: p.name,
        reason: "Not enough active participants in the room (minimum 3).",
        validOutCount: (adj.get(p.id) ?? []).length,
        validInCount: inCount.get(p.id) ?? 0,
      })),
      blockingRules: [],
    };
  }

  const bottlenecks: ConflictBottleneck[] = [];
  for (const p of activeParticipants) {
    const outCnt = (adj.get(p.id) ?? []).length;
    const inCnt = inCount.get(p.id) ?? 0;
    if (outCnt === 0 || inCnt === 0) {
      const reasons: string[] = [];
      if (outCnt === 0) reasons.push("has 0 valid gift recipients");
      if (inCnt === 0) reasons.push("can receive a gift from 0 participants");
      bottlenecks.push({
        participantId: p.id,
        participantName: p.name,
        reason: `${p.name} ${reasons.join(" and ")}.`,
        validOutCount: outCnt,
        validInCount: inCnt,
      });
    }
  }

  if (bottlenecks.length === 0 && hallSet.length > 0) {
    const neighborUnion = new Set<string>();
    for (const id of hallSet) {
      for (const rec of adj.get(id) ?? []) neighborUnion.add(rec);
    }
    const names = hallSet.map((id) => byId.get(id)?.name ?? id);
    for (const id of hallSet) {
      const p = byId.get(id);
      if (!p) continue;
      bottlenecks.push({
        participantId: p.id,
        participantName: p.name,
        reason: `${p.name} is part of a constrained group (${names.join(", ")}) competing for only ${neighborUnion.size} valid recipient(s).`,
        validOutCount: (adj.get(p.id) ?? []).length,
        validInCount: inCount.get(p.id) ?? 0,
      });
    }
  }

  const bottleneckSet = new Set(bottlenecks.map((b) => b.participantId));
  const blockingRules: ConflictRuleSummary[] = exclusions
    .filter((r) => byId.has(r.fromId) && byId.has(r.toId))
    .filter(
      (r) =>
        bottleneckSet.size === 0 ||
        bottleneckSet.has(r.fromId) ||
        bottleneckSet.has(r.toId)
    )
    .map((r) => ({
      id: r.id,
      fromName: byId.get(r.fromId)?.name ?? r.fromId,
      toName: byId.get(r.toId)?.name ?? r.toId,
      direction: r.direction,
      label: r.label,
    }));

  const primaryNames = bottlenecks.map((b) => b.participantName).join(", ");
  const summary =
    bottlenecks.length > 0
      ? `Draw blocked by exclusion constraints around ${primaryNames}. Relax at least one rule to unlock a valid matching.`
      : "No valid Secret Santa matching exists under the current exclusion rules.";

  return {
    summary,
    bottlenecks,
    blockingRules,
  };
}

export function generateConstrainedDraw(
  participants: Participant[],
  exclusions: ExclusionRule[],
  rng: () => number = Math.random
): DrawResult {
  const active = getActiveParticipants(participants);
  const activeIds = active.map((p) => p.id);
  const blocked = buildBlockedMap(activeIds, exclusions);

  const adj = new Map<string, string[]>();
  for (const id of activeIds) {
    const blk = blocked.get(id) ?? new Set([id]);
    adj.set(
      id,
      activeIds.filter((other) => !blk.has(other))
    );
  }

  if (active.length < 3) {
    return {
      ok: false,
      conflict: buildConflictReport(active, exclusions, adj, []),
    };
  }

  // Fast degree check before searching
  const inDegree = new Map<string, number>();
  for (const id of activeIds) inDegree.set(id, 0);
  for (const id of activeIds) {
    for (const target of adj.get(id) ?? []) {
      inDegree.set(target, (inDegree.get(target) ?? 0) + 1);
    }
  }
  const zeroDegreeNodes = activeIds.filter(
    (id) => (adj.get(id)?.length ?? 0) === 0 || (inDegree.get(id) ?? 0) === 0
  );
  if (zeroDegreeNodes.length > 0) {
    return {
      ok: false,
      conflict: buildConflictReport(active, exclusions, adj, zeroDegreeNodes),
    };
  }

  // 1. Prefer a single Hamiltonian cycle so future dropout splicing stays O(1)
  const hamiltonian = findHamiltonianCycle(activeIds, adj, rng);
  if (hamiltonian) {
    return {
      ok: true,
      assignments: hamiltonian,
      isHamiltonianCycle: true,
    };
  }

  // 2. Fallback to any valid derangement (multiple cycles) if single cycle isn't possible
  const { assignments, hallSet } = findBipartiteDerangement(activeIds, adj, rng);
  if (assignments) {
    return {
      ok: true,
      assignments,
      isHamiltonianCycle: isSingleHamiltonianCycle(assignments),
    };
  }

  return {
    ok: false,
    conflict: buildConflictReport(active, exclusions, adj, hallSet),
  };
}

/**
 * Exact minimum-perturbation derangement using Min-Cost Max-Flow (SPFA).
 * Cost 0 to preserve existing assignment (giver -> oldReceiver), cost 1 for any new valid edge.
 */
function findMinPerturbationDerangement(
  remainingIds: string[],
  currentAssignments: AssignmentMap,
  adj: Map<string, string[]>
): AssignmentMap | null {
  const n = remainingIds.length;
  if (n < 3) return null;

  // Nodes:
  // 0 = SOURCE
  // 1..n = givers
  // n+1..2n = receivers
  // 2n+1 = SINK
  const SOURCE = 0;
  const SINK = 2 * n + 1;
  const totalNodes = 2 * n + 2;

  interface Edge {
    to: number;
    rev: number;
    cap: number;
    cost: number;
  }

  const graph: Edge[][] = Array.from({ length: totalNodes }, () => []);
  const addEdge = (from: number, to: number, cap: number, cost: number) => {
    graph[from].push({ to, rev: graph[to].length, cap, cost });
    graph[to].push({ to: from, rev: graph[from].length - 1, cap: 0, cost: -cost });
  };

  const indexOf = new Map(remainingIds.map((id, idx) => [id, idx]));

  for (let i = 0; i < n; i++) {
    addEdge(SOURCE, 1 + i, 1, 0);
    addEdge(n + 1 + i, SINK, 1, 0);

    const giverId = remainingIds[i];
    const prevRec = currentAssignments[giverId];
    const allowed = adj.get(giverId) ?? [];

    // Add preserved edge first so tie-breaks naturally prefer zero-cost edges
    const ordered = [...allowed].sort((a, b) =>
      a === prevRec ? -1 : b === prevRec ? 1 : 0
    );

    for (const recId of ordered) {
      const j = indexOf.get(recId);
      if (j === undefined) continue;
      const cost = recId === prevRec ? 0 : 1;
      addEdge(1 + i, n + 1 + j, 1, cost);
    }
  }

  let flow = 0;
  const INF = 1e9;

  while (flow < n) {
    const dist = new Array<number>(totalNodes).fill(INF);
    const parentNode = new Array<number>(totalNodes).fill(-1);
    const parentEdge = new Array<number>(totalNodes).fill(-1);
    const inQueue = new Array<boolean>(totalNodes).fill(false);

    dist[SOURCE] = 0;
    const queue: number[] = [SOURCE];
    inQueue[SOURCE] = true;

    for (let head = 0; head < queue.length; head++) {
      const u = queue[head];
      inQueue[u] = false;
      for (let eIdx = 0; eIdx < graph[u].length; eIdx++) {
        const e = graph[u][eIdx];
        if (e.cap > 0 && dist[u] + e.cost < dist[e.to]) {
          dist[e.to] = dist[u] + e.cost;
          parentNode[e.to] = u;
          parentEdge[e.to] = eIdx;
          if (!inQueue[e.to]) {
            queue.push(e.to);
            inQueue[e.to] = true;
          }
        }
      }
    }

    if (dist[SINK] === INF) break;

    let push = n - flow;
    for (let v = SINK; v !== SOURCE; v = parentNode[v]) {
      const u = parentNode[v];
      const e = graph[u][parentEdge[v]];
      push = Math.min(push, e.cap);
    }
    for (let v = SINK; v !== SOURCE; v = parentNode[v]) {
      const u = parentNode[v];
      const e = graph[u][parentEdge[v]];
      e.cap -= push;
      graph[v][e.rev].cap += push;
    }
    flow += push;
  }

  if (flow < n) return null;

  const result: AssignmentMap = {};
  for (let i = 0; i < n; i++) {
    const giverId = remainingIds[i];
    for (const e of graph[1 + i]) {
      if (e.to >= n + 1 && e.to <= 2 * n && e.cap === 0) {
        result[giverId] = remainingIds[e.to - (n + 1)];
        break;
      }
    }
  }
  return result;
}

export function repairDropout(
  currentAssignments: AssignmentMap,
  droppedId: string,
  participants: Participant[],
  exclusions: ExclusionRule[]
): RepairResult {
  const remainingParticipants = participants.filter(
    (p) => p.id !== droppedId && p.status !== "DROPPED"
  );
  const remainingIds = remainingParticipants.map((p) => p.id);
  const blocked = buildBlockedMap(remainingIds, exclusions);

  const adj = new Map<string, string[]>();
  for (const id of remainingIds) {
    const blk = blocked.get(id) ?? new Set([id]);
    adj.set(
      id,
      remainingIds.filter((other) => !blk.has(other))
    );
  }

  if (remainingIds.length < 3) {
    return {
      ok: false,
      changedCount: 0,
      unaffectedCount: 0,
      repairedEdges: [],
      auditSummary: `Cannot repair draw: only ${remainingIds.length} active participants remain (minimum 3 required).`,
      conflict: buildConflictReport(remainingParticipants, exclusions, adj, remainingIds),
    };
  }

  const droppedReceiverId = currentAssignments[droppedId];
  const orphanGiverId = Object.keys(currentAssignments).find(
    (g) => g !== droppedId && currentAssignments[g] === droppedId
  );

  // Step 1: Attempt O(1) surgical splice (orphanGiver -> dropped -> droppedReceiver becomes orphanGiver -> droppedReceiver)
  if (
    orphanGiverId &&
    droppedReceiverId &&
    orphanGiverId !== droppedReceiverId &&
    remainingIds.includes(orphanGiverId) &&
    remainingIds.includes(droppedReceiverId)
  ) {
    const isAllowed = !(blocked.get(orphanGiverId)?.has(droppedReceiverId) ?? true);
    if (isAllowed) {
      const nextAssignments: AssignmentMap = {};
      let validExisting = true;
      for (const g of remainingIds) {
        if (g === orphanGiverId) {
          nextAssignments[g] = droppedReceiverId;
        } else {
          const target = currentAssignments[g];
          if (
            !target ||
            target === droppedId ||
            !remainingIds.includes(target) ||
            (blocked.get(g)?.has(target) ?? true)
          ) {
            validExisting = false;
            break;
          }
          nextAssignments[g] = target;
        }
      }

      if (validExisting && Object.keys(nextAssignments).length === remainingIds.length) {
        const unaffectedCount = remainingIds.length - 1;
        return {
          ok: true,
          nextAssignments,
          changedCount: 1,
          unaffectedCount,
          repairedEdges: [
            {
              giverId: orphanGiverId,
              oldReceiverId: droppedId,
              newReceiverId: droppedReceiverId,
              kind: "spliced",
            },
          ],
          method: "splice",
          auditSummary: `O(1) surgical splice completed: 1 edge updated, ${unaffectedCount} unaffected.`,
        };
      }
    }
  }

  // Step 2: Minimum-perturbation local repair preserving as many existing edges as possible
  const nextAssignments = findMinPerturbationDerangement(
    remainingIds,
    currentAssignments,
    adj
  );

  if (!nextAssignments) {
    return {
      ok: false,
      changedCount: 0,
      unaffectedCount: 0,
      repairedEdges: [],
      auditSummary:
        "Dropout repair blocked: remaining participants cannot satisfy all exclusion rules.",
      conflict: buildConflictReport(remainingParticipants, exclusions, adj, remainingIds),
    };
  }

  const repairedEdges: RepairEdge[] = [];
  for (const giverId of remainingIds) {
    const oldReceiverId = currentAssignments[giverId];
    const newReceiverId = nextAssignments[giverId];
    if (oldReceiverId !== newReceiverId) {
      repairedEdges.push({
        giverId,
        oldReceiverId,
        newReceiverId,
        kind: "rerouted",
      });
    }
  }

  const changedCount = repairedEdges.length;
  const unaffectedCount = remainingIds.length - changedCount;

  return {
    ok: true,
    nextAssignments,
    changedCount,
    unaffectedCount,
    repairedEdges,
    method: "min-perturbation",
    auditSummary: `Minimum-perturbation repair completed: ${changedCount} edge${
      changedCount === 1 ? "" : "s"
    } updated, ${unaffectedCount} unaffected.`,
  };
}

export function isDuplicateExclusionRule(
  exclusions: ExclusionRule[],
  fromId: string,
  toId: string,
  direction: ExclusionDirection
): boolean {
  if (!fromId || !toId || fromId === toId) return false;
  return exclusions.some((r) => {
    if (r.direction === "mutual") {
      return (
        (r.fromId === fromId && r.toId === toId) ||
        (r.fromId === toId && r.toId === fromId)
      );
    }
    return direction === "directed" && r.fromId === fromId && r.toId === toId;
  });
}

export function analyzeExclusionFeasibility(
  participants: Participant[],
  exclusions: ExclusionRule[]
): FeasibilityDiagnostics {
  const active = getActiveParticipants(participants);
  const activeIds = active.map((p) => p.id);
  const byId = new Map(active.map((p) => [p.id, p]));
  const blocked = buildBlockedMap(activeIds, exclusions);

  const outCounts: Record<string, number> = {};
  const inCounts: Record<string, number> = {};
  for (const id of activeIds) {
    outCounts[id] = 0;
    inCounts[id] = 0;
  }

  for (const u of activeIds) {
    const blk = blocked.get(u) ?? new Set([u]);
    for (const v of activeIds) {
      if (!blk.has(v)) {
        outCounts[u] += 1;
        inCounts[v] += 1;
      }
    }
  }

  const zeroOutParticipants = active
    .filter((p) => outCounts[p.id] === 0)
    .map((p) => ({ id: p.id, name: p.name }));
  const zeroInParticipants = active
    .filter((p) => inCounts[p.id] === 0)
    .map((p) => ({ id: p.id, name: p.name }));

  const activeRules = exclusions.filter(
    (r) => byId.has(r.fromId) && byId.has(r.toId)
  );
  const threePlayerMutualWarning =
    active.length === 3 && activeRules.some((r) => r.direction === "mutual");

  const drawCheck = generateConstrainedDraw(active, exclusions);
  const feasible = drawCheck.ok;

  const deadlockedSet = new Set<string>([
    ...zeroOutParticipants.map((p) => p.id),
    ...zeroInParticipants.map((p) => p.id),
    ...(drawCheck.conflict?.bottlenecks.map((b) => b.participantId) ?? []),
  ]);

  const messages: string[] = [];
  if (active.length < 3) {
    messages.push(
      `At least 3 active participants are required for a Secret Santa draw (currently ${active.length}).`
    );
  } else {
    if (threePlayerMutualWarning) {
      messages.push(
        "In a 3-player room, even 1 mutual block makes a draw impossible — use a one-way rule (→) instead."
      );
    }

    const zeroOutSet = new Set(zeroOutParticipants.map((p) => p.id));
    for (const p of zeroOutParticipants) {
      messages.push(
        `${p.name} has 0 available matches left — remove a rule involving ${p.name} or switch it to a one-way rule.`
      );
    }
    for (const p of zeroInParticipants) {
      if (!zeroOutSet.has(p.id)) {
        messages.push(
          `No one can draw ${p.name} under current rules — remove a rule targeting ${p.name} or switch it to a one-way rule.`
        );
      }
    }

    if (!feasible && messages.length === 0) {
      messages.push(
        "These rules block every valid Secret Santa loop — try removing 1 rule."
      );
    }
  }

  let suggestedRule: FeasibilityDiagnostics["suggestedRule"];
  if (!feasible && activeRules.length > 0) {
    const picked =
      activeRules.find(
        (r) =>
          r.direction === "mutual" &&
          (deadlockedSet.has(r.fromId) || deadlockedSet.has(r.toId))
      ) ??
      activeRules.find((r) => r.direction === "mutual") ??
      activeRules.find(
        (r) => deadlockedSet.has(r.fromId) || deadlockedSet.has(r.toId)
      ) ??
      activeRules[0];

    suggestedRule = {
      id: picked.id,
      fromId: picked.fromId,
      toId: picked.toId,
      fromName: byId.get(picked.fromId)?.name ?? picked.fromId,
      toName: byId.get(picked.toId)?.name ?? picked.toId,
      direction: picked.direction,
      label: picked.label,
      canConvertToDirected: picked.direction === "mutual",
    };
  }

  return {
    feasible,
    activeCount: active.length,
    zeroOutParticipants,
    zeroInParticipants,
    deadlockedIds: Array.from(deadlockedSet),
    outCounts,
    inCounts,
    threePlayerMutualWarning,
    messages,
    suggestedRule,
  };
}
