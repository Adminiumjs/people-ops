/** Organisation's reads and writes through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult } from "../../../hr/door.ts";
import type { Row } from "../../../wire.ts";
import { hrOf, readPeople } from "../people/reads.ts";
import type { HrPerson } from "../people/model.ts";
import { departmentChange, departmentsFrom, type DepartmentForm, type OrgDepartment } from "./model.ts";

export interface OrgRead {
  departments: OrgDepartment[];
  people: HrPerson[];
}

export async function readOrganisation(door: DeskDoor): Promise<OrgRead> {
  const { people, org } = await readPeople(door);
  return { departments: departmentsFrom(org.departments, org.positions, people), people };
}

/** A new department, or a change to one; null when nothing changed. */
export async function saveDepartment(door: DeskDoor, before: OrgDepartment | null, form: DepartmentForm): Promise<HrResult<Row> | null> {
  const values = departmentChange(before, form);
  if (Object.keys(values).length === 0) return null;
  const hr = hrOf(door);
  return before === null ? hr.create("departments", values) : hr.save("departments", before.id, values, { name: before.name, lead: before.lead });
}

export const removeDepartment = (door: DeskDoor, d: OrgDepartment): Promise<HrResult<null>> => hrOf(door).remove("departments", d.id);

export const addPosition = (door: DeskDoor, d: OrgDepartment, name: string): Promise<HrResult<Row>> => hrOf(door).create("positions", { name: name.trim(), department_id: d.id });

export const renamePosition = (door: DeskDoor, id: string, before: string, name: string): Promise<HrResult<Row>> => hrOf(door).save("positions", id, { name: name.trim() }, { name: before });

export const removePosition = (door: DeskDoor, id: string): Promise<HrResult<null>> => hrOf(door).remove("positions", id);
