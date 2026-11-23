/** Every table of the app, one module per group. */
import type { Table } from "../columns.ts";
import { ORG_TABLES } from "./org.ts";

export const TABLES: Table[] = [...ORG_TABLES];
