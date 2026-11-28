/**
 * The app's mail: `outbox` holds one row per message, and the leave engine
 * queues into it from the same transaction that writes a notice. A notice's
 * kind `x` is sent as `leave-x`; an undeclared kind keeps the notice and sends
 * no mail (S15n).
 *
 * The words in `emails.ts` are plain and English until T08 writes the designed
 * mails in eight languages. No template can name a leave type: a notice holds
 * none, and the expiry notice's words are the ones stored when it was written.
 */
export const KINDS = [
  "leave-asked",
  "leave-step",
  "leave-change-asked",
  "leave-decided",
  "leave-cancelled",
  "leave-withdrawn",
  "leave-sick-reported",
  // A report's end (lane A's `sick/end`), told to whoever was told of the report, less whoever ended it.
  "leave-sick-ended",
  "leave-recorded",
  "leave-returned",
  "leave-expiry",
  // HR's recount or change of terms moved the person's days (lane A's B10); told to the person.
  "leave-adjusted",
  // The daily job (lane A's B14-B16): a request has waited, so the next person up may decide it too (M03).
  "leave-waited",
  // A sick report's last day has gone by: the person is asked whether they are still off (M11).
  "leave-still-off",
  // A cover's days have begun: the cover is told, and no notice names whom they cover for (M12).
  "leave-covering",
  // A leaver's last day: what they are owed is worked out, and no notice carries a figure (M17).
  "leave-days-owed",
  // How many confidential documents run out soon, and the first date (S39, M16); told to each Confidential holder.
  "records-expiring",
  // M18, the weekly team note (release 2, S53): told to each manager on Friday morning; the engine writes the body.
  "leave-weekly",
] as const;
export type Kind = (typeof KINDS)[number];

/** A template's key: the app's own, in the one spelling keys take. */
export const templateKey = (kind: Kind) => `hr-${kind}`;

export const OUTBOX = {
  table: "outbox",
  columns: {
    kind: "kind",
    status: "status",
    to: "to_address",
    language: "language",
    due: "due_at",
    sentAt: "sent_at",
    error: "error",
    skipReason: "skip_reason",
    bodyOverride: "body_override",
    relayAcceptedAt: "relay_accepted_at",
    repeatKey: "repeat_key",
    was: "was",
  },
  links: { notice: "notice_id", request: "request_id", expiry: "expiry_id" },
  recipient: { via: "employee_id", table: "employees", email: "work_email", name: "name", language: "language" },
  settings: { table: "settings", name: "company_name", replyTo: "reply_to" },
  kinds: Object.fromEntries(KINDS.map((kind) => [kind, templateKey(kind)])),
  classes: Object.fromEntries(KINDS.map((kind) => [kind, "service"])),
};
