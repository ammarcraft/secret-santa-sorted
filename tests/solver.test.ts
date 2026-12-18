import { describe, expect, it } from "vitest";
import {
  analyzeExclusionFeasibility,
  generateConstrainedDraw,
  isDuplicateExclusionRule,
  isSingleHamiltonianCycle,
  repairDropout,
} from "../src/lib/solver";
import { santaApi, ApiError } from "../src/lib/api";
import type { AssignmentMap, ExclusionRule, Participant } from "../src/lib/types";

function makeParticipants(names: string[]): Participant[] {
  return names.map((name, idx) => ({
    id: `p${idx + 1}`,
    name,
    isHost: idx === 0,
    status: "READY",
    wishlist: [],
  }));
}

function assertValidDerangement(
  assignments: AssignmentMap,
  participants: Participant[],
  exclusions: ExclusionRule[]
) {
  const active = participants.filter((p) => p.status !== "DROPPED");
  const activeIds = new Set(active.map((p) => p.id));

  expect(Object.keys(assignments).sort()).toEqual([...activeIds].sort());

  const receivers = new Set(Object.values(assignments));
  expect(receivers.size).toBe(active.length);

  for (const [giver, receiver] of Object.entries(assignments)) {
    expect(activeIds.has(giver)).toBe(true);
    expect(activeIds.has(receiver)).toBe(true);
    expect(giver).not.toBe(receiver);

    for (const rule of exclusions) {
      if (rule.fromId === giver && rule.toId === receiver) {
        throw new Error(`Violated exclusion ${rule.fromId} -> ${rule.toId}`);
      }
      if (rule.direction === "mutual" && rule.toId === giver && rule.fromId === receiver) {
        throw new Error(`Violated mutual exclusion ${rule.toId} <-> ${rule.fromId}`);
      }
    }
  }
}

describe("Secret Santa Constrained Solver", () => {
  it("generates a valid Hamiltonian cycle draw for normal participants", () => {
    const participants = makeParticipants([
      "Aarav",
      "Diya",
      "Kabir",
      "Meera",
      "Rohan",
      "Zoya",
    ]);
    const res = generateConstrainedDraw(participants, []);
    expect(res.ok).toBe(true);
    expect(res.assignments).toBeDefined();
    expect(res.isHamiltonianCycle).toBe(true);
    assertValidDerangement(res.assignments!, participants, []);
    expect(isSingleHamiltonianCycle(res.assignments!)).toBe(true);
  });

  it("respects both mutual and directed exclusion rules", () => {
    const participants = makeParticipants(["Alice", "Bob", "Charlie", "Diana", "Evan"]);
    const exclusions: ExclusionRule[] = [
      { id: "e1", fromId: "p1", toId: "p2", direction: "mutual", label: "Couples" },
      { id: "e2", fromId: "p3", toId: "p4", direction: "directed", label: "Last Year" },
      { id: "e3", fromId: "p3", toId: "p5", direction: "directed", label: "Last Year" },
      { id: "e4", fromId: "p3", toId: "p1", direction: "directed", label: "Roommates" },
    ];

    // Charlie (p3) can ONLY give to Bob (p2) due to directed rules, while others must respect all rules
    for (let i = 0; i < 10; i++) {
      const res = generateConstrainedDraw(participants, exclusions);
      expect(res.ok).toBe(true);
      expect(res.assignments!.p3).toBe("p2");
      assertValidDerangement(res.assignments!, participants, exclusions);
    }
  });

  it("returns a structured conflict report on impossible rules without throwing", () => {
    const participants = makeParticipants(["Aarav", "Diya", "Kabir", "Meera"]);
    // Aarav cannot give to anyone
    const exclusions: ExclusionRule[] = [
      { id: "e1", fromId: "p1", toId: "p2", direction: "directed", label: "Roommates" },
      { id: "e2", fromId: "p1", toId: "p3", direction: "directed", label: "Couples" },
      { id: "e3", fromId: "p1", toId: "p4", direction: "directed", label: "Last Year" },
    ];

    const res = generateConstrainedDraw(participants, exclusions);
    expect(res.ok).toBe(false);
    expect(res.conflict).toBeDefined();
    expect(res.conflict!.bottlenecks.some((b) => b.participantId === "p1")).toBe(true);
    expect(res.conflict!.blockingRules.length).toBe(3);

    // Also test Hall's Theorem bottleneck (2 people both only allowed to give to 1 person)
    const hallExclusions: ExclusionRule[] = [
      { id: "h1", fromId: "p1", toId: "p2", direction: "directed" },
      { id: "h2", fromId: "p1", toId: "p3", direction: "directed" },
      { id: "h3", fromId: "p2", toId: "p1", direction: "directed" },
      { id: "h4", fromId: "p2", toId: "p3", direction: "directed" },
    ];
    const hallRes = generateConstrainedDraw(participants, hallExclusions);
    expect(hallRes.ok).toBe(false);
    expect(hallRes.conflict).toBeDefined();
    expect(hallRes.conflict!.bottlenecks.length).toBeGreaterThan(0);
  });

  it("performs O(1) surgical splice dropout when spliced edge is allowed", () => {
    const participants = makeParticipants([
      "Aarav",
      "Diya",
      "Kabir",
      "Meera",
      "Rohan",
      "Zoya",
    ]);
    const current: AssignmentMap = {
      p1: "p2",
      p2: "p3",
      p3: "p4",
      p4: "p5",
      p5: "p6",
      p6: "p1",
    };

    const repair = repairDropout(current, "p3", participants, []);
    expect(repair.ok).toBe(true);
    expect(repair.method).toBe("splice");
    expect(repair.changedCount).toBe(1);
    expect(repair.unaffectedCount).toBe(4);
    expect(repair.nextAssignments).toEqual({
      p1: "p2",
      p2: "p4",
      p4: "p5",
      p5: "p6",
      p6: "p1",
    });

    // Zero pair leakage in auditSummary
    for (const p of participants) {
      expect(repair.auditSummary).not.toContain(p.name);
      expect(repair.auditSummary).not.toContain(p.id);
    }
  });

  it("falls back to minimum-perturbation local repair when splice is blocked", () => {
    const participants = makeParticipants(["Aarav", "Diya", "Kabir", "Meera", "Rohan"]);
    const current: AssignmentMap = {
      p1: "p2",
      p2: "p3",
      p3: "p4",
      p4: "p5",
      p5: "p1",
    };
    // Dropping p3 would splice p2 -> p4, which is explicitly excluded!
    const exclusions: ExclusionRule[] = [
      { id: "e1", fromId: "p2", toId: "p4", direction: "mutual", label: "Roommates" },
    ];

    const repair = repairDropout(current, "p3", participants, exclusions);
    expect(repair.ok).toBe(true);
    expect(repair.method).toBe("min-perturbation");
    expect(repair.changedCount).toBe(2);
    expect(repair.unaffectedCount).toBe(2);

    const remaining = participants.filter((p) => p.id !== "p3");
    assertValidDerangement(repair.nextAssignments!, remaining, exclusions);

    for (const p of participants) {
      expect(repair.auditSummary).not.toContain(p.name);
    }
  });

  it("handles consecutive double dropouts cleanly without breaking constraints", () => {
    const participants = makeParticipants([
      "Aarav",
      "Diya",
      "Kabir",
      "Meera",
      "Rohan",
      "Zoya",
    ]);
    const exclusions: ExclusionRule[] = [
      { id: "e1", fromId: "p1", toId: "p3", direction: "mutual", label: "Couples" },
      { id: "e2", fromId: "p2", toId: "p5", direction: "directed", label: "Last Year" },
    ];

    const draw = generateConstrainedDraw(participants, exclusions);
    expect(draw.ok).toBe(true);

    // First dropout: p2
    const firstRepair = repairDropout(draw.assignments!, "p2", participants, exclusions);
    expect(firstRepair.ok).toBe(true);
    const afterFirst = participants.map((p) =>
      p.id === "p2" ? { ...p, status: "DROPPED" as const } : p
    );
    assertValidDerangement(firstRepair.nextAssignments!, afterFirst, exclusions);

    // Second consecutive dropout: p4
    const secondRepair = repairDropout(
      firstRepair.nextAssignments!,
      "p4",
      afterFirst,
      exclusions
    );
    expect(secondRepair.ok).toBe(true);
    const afterSecond = afterFirst.map((p) =>
      p.id === "p4" ? { ...p, status: "DROPPED" as const } : p
    );
    assertValidDerangement(secondRepair.nextAssignments!, afterSecond, exclusions);
  });

  it.each([3, 6, 12, 24])(
    "handles constrained draws and dropout repair for %i participants",
    (count) => {
      const participants = makeParticipants(
        Array.from({ length: count }, (_, i) => `Friend_${i + 1}`)
      );
      const exclusions: ExclusionRule[] =
        count >= 4
          ? [
              {
                id: "ex1",
                fromId: "p1",
                toId: "p2",
                direction: "mutual",
                label: "Couples",
              },
            ]
          : [];

      const draw = generateConstrainedDraw(participants, exclusions);
      expect(draw.ok).toBe(true);
      expect(draw.isHamiltonianCycle).toBe(true);
      assertValidDerangement(draw.assignments!, participants, exclusions);

      if (count > 3) {
        const repair = repairDropout(
          draw.assignments!,
          `p${count}`,
          participants,
          exclusions
        );
        expect(repair.ok).toBe(true);
        const remaining = participants.slice(0, count - 1);
        assertValidDerangement(repair.nextAssignments!, remaining, exclusions);
      }
    }
  );

  it("enforces dynamic maxPlayers (3..24) and rejects joins when full", async () => {
    const { room } = await santaApi.createRoom({
      code: "CAP-12",
      title: "12-Friend Circle",
      hostName: "Host",
      maxPlayers: 4,
    });
    expect(room.maxPlayers).toBe(4);

    await santaApi.joinRoom("CAP-12", { name: "Two" });
    await santaApi.joinRoom("CAP-12", { name: "Three" });
    const full = await santaApi.joinRoom("CAP-12", { name: "Four" });
    expect(full.room.participants.length).toBe(4);

    await expect(
      santaApi.joinRoom("CAP-12", { name: "Five" })
    ).rejects.toThrow(ApiError);

    await expect(
      santaApi.createRoom({
        code: "TOO-BIG",
        title: "Too Big",
        hostName: "Host",
        maxPlayers: 30,
      })
    ).rejects.toThrow(ApiError);
  });

  it.each([3, 5, 6, 12])(
    "prefers a single Hamiltonian cycle (no 2-cycles) for N=%i",
    (count) => {
      const participants = makeParticipants(
        Array.from({ length: count }, (_, i) => `Member_${i + 1}`)
      );
      const res = generateConstrainedDraw(participants, []);
      expect(res.ok).toBe(true);
      expect(res.isHamiltonianCycle).toBe(true);
      expect(isSingleHamiltonianCycle(res.assignments!)).toBe(true);
      // Verify no mutual 2-cycles A <-> B
      for (const [a, b] of Object.entries(res.assignments!)) {
        expect(res.assignments![b]).not.toBe(a);
      }
      assertValidDerangement(res.assignments!, participants, []);
    }
  );

  it("falls back to multi-cycle derangement cover only when exclusions forbid a single cycle", () => {
    const participants = makeParticipants(["A", "B", "C", "D", "E"]);
    // Disconnect {p1, p2, p3} from {p4, p5} -> only a 3 + 2 derangement cover is possible
    const exclusions: ExclusionRule[] = [
      { id: "x1", fromId: "p1", toId: "p4", direction: "mutual" },
      { id: "x2", fromId: "p1", toId: "p5", direction: "mutual" },
      { id: "x3", fromId: "p2", toId: "p4", direction: "mutual" },
      { id: "x4", fromId: "p2", toId: "p5", direction: "mutual" },
      { id: "x5", fromId: "p3", toId: "p4", direction: "mutual" },
      { id: "x6", fromId: "p3", toId: "p5", direction: "mutual" },
    ];
    const res = generateConstrainedDraw(participants, exclusions);
    expect(res.ok).toBe(true);
    expect(res.isHamiltonianCycle).toBe(false);
    expect(isSingleHamiltonianCycle(res.assignments!)).toBe(false);
    assertValidDerangement(res.assignments!, participants, exclusions);
  });

  it("unlocks clues one-by-one, persists state, and locks at 0 hearts", async () => {
    await santaApi.launchDemoRoom();
    const initial = await santaApi.getParticipantSelfView("DEMO-26", "p_aarav");
    expect(initial).not.toBeNull();
    expect(initial!.incomingSantaClues.totalClues).toBe(3);
    expect(initial!.incomingSantaClues.guessState.unlockedCount).toBe(0);
    expect(initial!.incomingSantaClues.unlockedClues).toEqual([]);

    // Unlock clue 1, 2, 3 sequentially
    const u1 = await santaApi.guessSanta("DEMO-26", "p_aarav", "unlock");
    expect(u1.self!.incomingSantaClues.guessState.unlockedCount).toBe(1);
    expect(u1.self!.incomingSantaClues.unlockedClues.length).toBe(1);

    const u2 = await santaApi.guessSanta("DEMO-26", "p_aarav", "unlock");
    expect(u2.self!.incomingSantaClues.guessState.unlockedCount).toBe(2);
    expect(u2.self!.incomingSantaClues.unlockedClues.length).toBe(2);

    const u3 = await santaApi.guessSanta("DEMO-26", "p_aarav", "unlock");
    expect(u3.self!.incomingSantaClues.guessState.unlockedCount).toBe(3);
    expect(u3.self!.incomingSantaClues.unlockedClues.length).toBe(3);

    // Extra unlock clamps at totalClues (3)
    const u4 = await santaApi.guessSanta("DEMO-26", "p_aarav", "unlock");
    expect(u4.self!.incomingSantaClues.guessState.unlockedCount).toBe(3);

    // Persists across fresh self-view fetch
    const persisted = await santaApi.getParticipantSelfView("DEMO-26", "p_aarav");
    expect(persisted!.incomingSantaClues.guessState.unlockedCount).toBe(3);
    expect(persisted!.incomingSantaClues.unlockedClues.length).toBe(3);

    // Create a room with 0 clues and deterministic Santa (E -> A) to test 0-clue & 0-heart locks
    const { room, hostId } = await santaApi.createRoom({
      code: "CLUE-0",
      title: "Clue Test",
      hostName: "A",
      maxPlayers: 5,
    });
    const j1 = await santaApi.joinRoom(room.code, { name: "B" });
    const j2 = await santaApi.joinRoom(room.code, { name: "C" });
    const j3 = await santaApi.joinRoom(room.code, { name: "D" });
    await santaApi.joinRoom(room.code, { name: "E" });
    await santaApi.addExclusion(room.code, {
      fromId: j1.participantId,
      toId: hostId,
      direction: "directed",
    });
    await santaApi.addExclusion(room.code, {
      fromId: j2.participantId,
      toId: hostId,
      direction: "directed",
    });
    await santaApi.addExclusion(room.code, {
      fromId: j3.participantId,
      toId: hostId,
      direction: "directed",
    });
    await santaApi.runDraw(room.code);

    const zeroAttempt = await santaApi.guessSanta(room.code, hostId, "unlock");
    expect(zeroAttempt.self!.incomingSantaClues.totalClues).toBe(0);
    expect(zeroAttempt.self!.incomingSantaClues.guessState.unlockedCount).toBe(0);

    // 3 deterministic wrong guesses (B, C, D) -> 0 hearts left & failed
    await santaApi.guessSanta(room.code, hostId, "guess", j1.participantId);
    await santaApi.guessSanta(room.code, hostId, "guess", j2.participantId);
    const thirdWrong = await santaApi.guessSanta(room.code, hostId, "guess", j3.participantId);
    expect(thirdWrong.correct).toBe(false);
    expect(thirdWrong.self!.incomingSantaClues.guessState.heartsLeft).toBe(0);
    expect(thirdWrong.self!.incomingSantaClues.guessState.failed).toBe(true);
  });

  it("diagnoses N=3 mutual rules, 0-match deadlocks, valid N=3 one-way rule, and duplicate rules", () => {
    const trio = makeParticipants(["Ammar", "Aarav", "King"]);

    // 1. N=3 with 1 mutual rule -> infeasible, explicit 3-player one-way hint
    const oneMutual: ExclusionRule[] = [
      { id: "r1", fromId: "p2", toId: "p1", direction: "mutual", label: "Roommates" },
    ];
    const diag1 = analyzeExclusionFeasibility(trio, oneMutual);
    expect(diag1.feasible).toBe(false);
    expect(diag1.threePlayerMutualWarning).toBe(true);
    expect(diag1.messages.some((m) => m.includes("In a 3-player room"))).toBe(true);
    expect(diag1.suggestedRule?.canConvertToDirected).toBe(true);

    // 2. N=3 with 2 mutual rules involving Aarav -> Aarav has 0 matches left
    const twoMutual: ExclusionRule[] = [
      { id: "r1", fromId: "p2", toId: "p1", direction: "mutual", label: "Roommates" },
      { id: "r2", fromId: "p3", toId: "p2", direction: "mutual", label: "Couples" },
    ];
    const diag2 = analyzeExclusionFeasibility(trio, twoMutual);
    expect(diag2.feasible).toBe(false);
    expect(diag2.zeroOutParticipants.map((p) => p.name)).toContain("Aarav");
    expect(diag2.zeroInParticipants.map((p) => p.name)).toContain("Aarav");
    expect(diag2.deadlockedIds).toContain("p2");
    expect(
      diag2.messages.some((m) => m.includes("Aarav has 0 available matches left"))
    ).toBe(true);

    // 3. N=3 with 1 one-way rule -> feasible and produces valid cycle
    const oneDirected: ExclusionRule[] = [
      { id: "r1", fromId: "p2", toId: "p1", direction: "directed", label: "Last Year" },
    ];
    const diag3 = analyzeExclusionFeasibility(trio, oneDirected);
    expect(diag3.feasible).toBe(true);
    expect(diag3.threePlayerMutualWarning).toBe(false);
    expect(diag3.messages).toEqual([]);
    const validTrioDraw = generateConstrainedDraw(trio, oneDirected);
    expect(validTrioDraw.ok).toBe(true);

    // 4. Duplicate rule detection
    expect(isDuplicateExclusionRule(oneMutual, "p1", "p2", "mutual")).toBe(true);
    expect(isDuplicateExclusionRule(oneMutual, "p1", "p2", "directed")).toBe(true);
    expect(isDuplicateExclusionRule(oneDirected, "p2", "p1", "directed")).toBe(true);
    expect(isDuplicateExclusionRule(oneDirected, "p1", "p2", "directed")).toBe(false);
  });
});
