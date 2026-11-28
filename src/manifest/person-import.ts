/**
 * HR's people file (A6, S15u): one line is one person, written as the add-a-person
 * sheet writes them. The person, their employment, their private details and their
 * first terms, dated by the file or else by their first day, never by today.
 *
 * A manager's cell holds a staff reference or a work address, never a name. A place
 * and a work pattern must already be there; a new position is made in the team the
 * line names, made first if it is new. No leave table and no account column is ever
 * filled from a file: what a person has taken comes through the leave door alone.
 */
export const PERSON_IMPORT = {
  root: "employees",
  keys: ["staff_ref", "work_email"],
  self: { column: "manager_id", header: "manager" },
  parts: [
    { table: "employment", via: "employee_id" },
    { table: "employee_private", via: "employee_id" },
    { table: "employment_terms", via: "employee_id", firstFrom: "valid_from" },
  ],
  find: [
    { column: "location_id", table: "locations", by: "name" },
    { in: "employment_terms", column: "pattern_id", table: "work_patterns", by: "name" },
  ],
  findOrCreate: [{ column: "position_id", table: "positions", by: "name", within: { column: "department_id", table: "departments", by: "name" } }],
};
