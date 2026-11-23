/** Every table of the app, one module per group. */
import type { Table } from "../columns.ts";
import { LEAVE_TABLES, POLICY_TABLES } from "./leave.ts";
import { ORG_TABLES } from "./org.ts";
import { RECORD_TABLES } from "./records.ts";

export const TABLES: Table[] = [...POLICY_TABLES, ...ORG_TABLES, ...LEAVE_TABLES, ...RECORD_TABLES];
