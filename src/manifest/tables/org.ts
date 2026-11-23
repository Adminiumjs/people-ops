/** The company's shape: its departments, and who is in them. */
import { id, named, staff, text, type Table } from "../columns.ts";

export const ORG_TABLES: Table[] = [
  {
    ref: "departments",
    ...named("Department", "Departments"),
    keyField: "name",
    columns: [id, text("name", 80, "Name", { semantic: "name", unique: true }), staff("lead", "Lead")],
  },
];
