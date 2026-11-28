/**
 * One request's own address (`time-off/<id>`, S31), read as the person who
 * opened it. The server's card says how they stand to it: their own request,
 * one they decide (as its manager, a cover, the next person up, or HR), or
 * none of their business, which reads exactly as a request that isn't there.
 */
import type { DeskDoor, Me } from "../../door.ts";
import type { LeaveDoorCard } from "../../leave.ts";
import type { NavView } from "../../nav.ts";
import { same } from "../../wire.ts";
import { readMyTimeOff, type MyTimeOff } from "../timeoff/reads.ts";

export type OneRequest =
  /** The person's own: drawn as its row of My time off, open. */
  | { kind: "own"; mine: MyTimeOff; row: MyTimeOff["requests"][number] }
  /** Somebody else's that this person decides or may act on: drawn as the decision. */
  | { kind: "decide"; card: LeaveDoorCard }
  | { kind: "none" };

export async function readOneRequest(door: DeskDoor, me: Me, id: string): Promise<OneRequest> {
  const card = await door.leave.card(id);
  if (card === null) return { kind: "none" };
  if (card.as !== "person") return { kind: "decide", card };
  const mine = await readMyTimeOff(door, me);
  const row = mine.requests.find((one) => same(one.id, id));
  return row === undefined ? { kind: "none" } : { kind: "own", mine, row };
}

/** The menu item the address lights once it is read: My time off for one's own, Approvals for a decision. */
export const lightsOf = (read: OneRequest): NavView | null => (read.kind === "own" ? "timeoff" : read.kind === "decide" ? "approvals" : null);
