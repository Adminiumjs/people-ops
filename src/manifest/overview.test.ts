/**
 * The Overview's words that the engine owns. Needs you's kinds are worded by
 * the engine in the reader's language (`email:leaveFigures.needsYou`, lane A's
 * `d5bc2228b`): the card carries no labels of its own, which would put English
 * over them. That the engine words them is proved on the engine side.
 */
import { describe, expect, it } from "vitest";

import { OVERVIEW_LAYOUT } from "./overview.ts";

type Item = { i: string; config?: { columns?: { name: string; enumLabels?: unknown; enumValues?: string[] }[] } };

describe("the Overview's Needs you", () => {
  it("names its kinds and leaves their words to the engine", () => {
    const card = (OVERVIEW_LAYOUT.items as unknown as Item[]).find((item) => item.i === "needs-you")!;
    const kind = card.config!.columns!.find((c) => c.name === "kind")!;
    expect(kind.enumValues).toEqual(["contested", "at-hr", "notices", "starts", "last-day", "confidential"]);
    expect(kind).not.toHaveProperty("enumLabels");
    expect(JSON.stringify(card)).not.toMatch(/Waiting at HR|Contested days|falling due/);
  });
});
