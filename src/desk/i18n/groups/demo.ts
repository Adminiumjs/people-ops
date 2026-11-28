/** The website's demo card (R6): who each sample person is, and the card's one line. Read by the Vite config, never drawn by the desk. */
import { group } from "../group.ts";

export const demo = group({
  "demo.persona.maya": ["Maya", "Maya", "Maya", "Maya", "Maya", "Maya", "Maya", "Maya"],
  "demo.persona.jonas": ["Jonas", "Jonas", "Jonas", "Jonas", "Jonas", "Jonas", "Jonas", "Jonas"],
  "demo.persona.priya": ["Priya", "Priya", "Priya", "Priya", "Priya", "Priya", "Priya", "Priya"],
  "demo.who.maya": ["An employee in the workshop", "Mitarbeiterin in der Werkstatt", "Employée à l’atelier", "Zaměstnankyně v dílně", "Medarbejder på værkstedet", "车间员工", "車間員工", "موظفة في الورشة"],
  "demo.who.jonas": ["A manager of six", "Leitet sechs Personen", "Responsable de six personnes", "Vedoucí šesti lidí", "Leder for seks personer", "管理六人的经理", "管理六人的主管", "مدير لستة أشخاص"],
  "demo.who.priya": ["HR", "Personalabteilung", "RH", "Personální oddělení", "HR", "人事部门", "人資部門", "الموارد البشرية"],
  "demo.note": [
    "Foundry's sample: nothing you do is saved",
    "Das Beispiel von Foundry: Was Sie tun, wird nicht gespeichert",
    "L’exemple de Foundry : rien de ce que vous faites n’est enregistré",
    "Ukázka firmy Foundry: nic z toho, co uděláte, se neuloží",
    "Foundrys eksempel: Intet af det, du gør, bliver gemt",
    "Foundry 的示例：您所做的任何操作都不会保存",
    "Foundry 的範例：您所做的任何操作都不會儲存",
    "نموذج Foundry: لا يُحفظ أي شيء تفعله",
  ],
});
