/** Me's calendar link (A7, S48): its reads and moves through the door, and what the card shows. The contract runs these same functions. */
import type { DeskDoor } from "../../door.ts";
import type { LeaveFeedLink } from "../../leave.ts";

/** The person's link, or null when they have no feed here (nobody in this app). */
export const readFeed = (door: DeskDoor): Promise<LeaveFeedLink | null> => door.leave.feed();

/** A new link; the old one stops at once. */
export const renewFeed = (door: DeskDoor) => door.leave.renewFeed();

export type FeedView = { kind: "hidden" } | { kind: "loading" } | { kind: "failed" } | { kind: "noAddress" } | { kind: "link"; link: string };

/**
 * What the card draws. A link just renewed wins over the one read. No feed
 * here: nothing is drawn. A server with no public address: said plainly,
 * never a link that would not open.
 */
export function feedView(read: LeaveFeedLink | null | "loading" | "failed", renewed?: string | null): FeedView {
  if (read === "loading") return { kind: "loading" };
  if (read === "failed") return { kind: "failed" };
  if (read === null) return { kind: "hidden" };
  const link = renewed === undefined ? read.link : renewed;
  return link === null || link === "" ? { kind: "noAddress" } : { kind: "link", link };
}
