/**
 * The leave door, as the matrices call it: one request's card, the decide
 * door (CONTRACT S15q) and the moves after it, each sent as the person
 * themselves would send it, with what they last saw.
 *
 * Tests only; nothing that ships imports it.
 */
import { randomBytes } from "node:crypto";

import { ok, type Caller, type Reply } from "./harness.ts";
import type { Row, Stand } from "./stand.ts";

/** One request as the door shows it to whoever asks (`GET …/:id/card`). */
export interface Card {
  id: string;
  as: "person" | "manager" | "cover" | "next-up" | "hr";
  status: string;
  step: number | null;
  name: string;
  first_day: string | null;
  last_day: string | null;
  units: number;
  updated_at: string | null;
  fits: boolean;
  may: string[];
  /** HR is stepping in, and must say why (S15q). */
  noteNeeded?: true;
  type?: { id: string; code: string };
  label?: "Time off";
  balance?: unknown[];
  events?: unknown[];
  proposal?: { first_day: string; last_day: string };
}

/** What a card says the person saw: the decide door needs both. */
export const seenOf = (card: Pick<Card, "status" | "updated_at">) => ({ status: card.status, updated_at: card.updated_at! });

/** A retry key of the length the door takes. */
export const retryKey = () => randomBytes(20).toString("hex");

export function door(stand: Stand) {
  const table = encodeURIComponent("hr_leave_requests");
  const leave = (path: string) => `/api/v1/leave/${stand.connectionId}/${path}`;
  const row = (id: unknown, verb: string) => leave(`${table}/${String(id)}/${verb}`);
  const card = (who: Caller, id: unknown) => who.get<{ data: Card }>(row(id, "card"));
  const cardOk = async (who: Caller, id: unknown) => ok(await card(who, id)).data;
  return {
    leave,
    row,
    card,
    cardOk,
    /** A request through the generic door, as the desk sends one. */
    ask: async (who: Caller, employeeId: string, typeId: unknown, first: string, last: string): Promise<Row> =>
      ok(await who.post<{ data: Row }>(stand.data("leave_requests"), { values: { employee_id: employeeId, leave_type_id: typeId, first_day: first, last_day: last } }), 201).data,
    /** Decide, from the card the decider has just read. */
    decide: async (who: Caller, id: unknown, to: "approved" | "declined", note?: string): Promise<Reply<{ data: Card }>> => {
      const seen = seenOf(await cardOk(who, id));
      return who.post<{ data: Card }>(row(id, "decide"), { to, seen, ...(note === undefined ? {} : { note }) });
    },
    /** Any other move, from the card the mover has just read. */
    move: async (who: Caller, id: unknown, verb: string, body: Row = {}, reader: Caller = who): Promise<Reply<{ data: Card }>> => {
      const seen = seenOf(await cardOk(reader, id));
      return who.post<{ data: Card }>(row(id, verb), { ...body, seen });
    },
    sick: (who: Caller, first: string) => who.post<{ data: Card }>(leave(`${table}/sick`), { first_day: first, client_key: retryKey() }),
    cover: (who: Caller, forUser: string, coverUser: string, from: string, to: string) =>
      who.post<{ data: { id: string } }>(leave("covers"), { for_user_id: forUser, cover_user_id: coverUser, from_day: from, to_day: to }),
    endCover: (who: Caller, id: string) => who.send<{ data: { id: string } }>("DELETE", leave(`covers/${id}`)),
  };
}

/** The fields a cover or the next person up must never be given. */
export const NOT_FOR_A_DECIDER_ONLY = ["type", "balance", "events"] as const;
