import { describe, expect, it } from "vitest";
import { countPendingSyncEntities, decideTransactionSync } from "./syncDecision";

describe("version-aware sync decisions", () => {
  it("pushes a new local transaction", () => expect(decideTransactionSync(1, 0, null)).toBe("push"));
  it("pulls a remote update when local has no pending edits", () => expect(decideTransactionSync(2, 2, 3)).toBe("pull"));
  it("pushes a local edit when remote still matches its base version", () => expect(decideTransactionSync(3, 2, 2)).toBe("push"));
  it("flags simultaneous edits as conflict", () => expect(decideTransactionSync(3, 2, 4)).toBe("conflict"));
  it("does not rewrite an unchanged record", () => expect(decideTransactionSync(2, 2, 2)).toBe("unchanged"));
});


describe("pending sync queue visibility", () => {
  it("counts offline local edits before an outbox row has been materialized", () => {
    expect(countPendingSyncEntities([{ id: "tx-1", version: 2, syncBaseVersion: 1 }], [])).toBe(1);
  });
  it("counts each entity once across local version and durable outbox records", () => {
    expect(countPendingSyncEntities(
      [{ id: "tx-1", version: 2, syncBaseVersion: 1 }, { id: "tx-2", version: 1, syncBaseVersion: 1 }],
      [{ entityId: "tx-1", status: "pending" }, { entityId: "tx-3", status: "failed" }, { entityId: "tx-4", status: "synced" }]
    )).toBe(2);
  });
});
