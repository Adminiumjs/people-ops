/**
 * The five types of leave a company starts with. A request, a sick report and every balance name one, so a
 * company without them could count nothing.
 *
 * A new install writes them as starting rows (`manifest/build.ts`), and the sample's rows point at those. A company
 * from before that holds none once it runs without the sample: HR's desk adds what is missing
 * (`desk/screens/hr/rules/types.ts`). The names are English: the desk says a built-in type in the reader's language
 * while it still has its English name (`desk/typeWord.ts`).
 */
export interface LeaveType {
  code: "annual" | "sick" | "parental" | "unpaid" | "toil";
  name: string;
  short_name: string;
  icon: string;
  color: string;
  kind: "balance" | "tracked";
  visibility: "as booked" | "discreet";
  needs_approval: boolean;
  asks_reason: boolean;
}

export const LEAVE_TYPES: readonly LeaveType[] = [
  { code: "annual", name: "Annual leave", short_name: "Annual", icon: "plane", color: "#0e7490", kind: "balance", visibility: "as booked", needs_approval: true, asks_reason: true },
  { code: "sick", name: "Sick leave", short_name: "Sick", icon: "thermometer", color: "#b3323f", kind: "tracked", visibility: "discreet", needs_approval: false, asks_reason: false },
  { code: "parental", name: "Parental leave", short_name: "Parental", icon: "baby", color: "#6d4fc4", kind: "tracked", visibility: "discreet", needs_approval: false, asks_reason: false },
  { code: "unpaid", name: "Unpaid leave", short_name: "Unpaid", icon: "calendar-minus", color: "#64748b", kind: "tracked", visibility: "as booked", needs_approval: true, asks_reason: true },
  { code: "toil", name: "Time in lieu", short_name: "In lieu", icon: "clock", color: "#0b7d59", kind: "balance", visibility: "as booked", needs_approval: true, asks_reason: true },
];
