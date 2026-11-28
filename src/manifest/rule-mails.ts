/**
 * The mails the app's rules send (T08: M14 and M15), in the eight
 * languages. The leave engine's own mails are in `emails.ts`; these go out from
 * `automations.ts`, about one row each, to the people the rule names:
 *
 *  - M14, a policy to read: to each person a version's read receipts list
 *    while they have not read it (AP-20);
 *  - M15, the first day: to the person, on the day their joining list starts;
 *    and a task: to whoever does it, on the day it is shown to them.
 *
 * M16 (a confidential document expiring) is not here: its table is read-logged,
 * and no rule may name one.
 *
 * A rule's mail reads the row as its reader does: a column their role is not
 * shown is empty. Its link (`{{recordUrl}}`) is the row's address on the desk
 * (`RECORD_ADDRESSES`), for somebody who can open it. A mail says what changed
 * and where to look: no leave, no figure, no other person's name.
 *
 * EVERY LANGUAGE BUT ENGLISH IS AN UNREVIEWED DRAFT until a native speaker has read it.
 */
import type { Tag } from "./labels.ts";

/** The rule mails, by the key of their template. */
export const RULE_MAILS = ["hr-policy-to-read", "hr-first-day", "hr-task-assigned"] as const;
export type RuleMail = (typeof RULE_MAILS)[number];

/**
 * Where a row the rules write about opens on the desk: `Documents` for a
 * policy, `First weeks` for a checklist and its tasks. The id is kept in the address; the desk opens the section.
 */
export const RECORD_ADDRESSES = {
  handbook_versions: "/documents/{id}",
  checklists: "/first-weeks/{id}",
  checklist_tasks: "/first-weeks/{id}",
};

interface RuleWords {
  /** The template's name in the console. */
  name: string;
  subject: string;
  preheader: string;
  heading: string;
  /** The paragraphs under the heading. */
  intro: string;
  /** The facts' labels. */
  facts: Record<string, string>;
  button: string;
  why: string;
}

export interface RuleMailWords {
  mails: Record<RuleMail, RuleWords>;
  footer: string;
}

/**
 * Short marks for the rule's values, expanded below, so a translator never retypes one:
 * {POLICY} the policy's title · {V} its version · {ON} the day it was published · {WHAT} what changed ·
 * {NAME} the person's name as they sign in · {DAY} the list's first day ·
 * {TASK} the task · {GROUP} its group · {DUE} its day · {APP} the workspace.
 */
const MARKS: Record<string, string> = {
  "{POLICY}": "{{policy}}",
  "{V}": "{{record.version}}",
  "{ON}": "{{record.published_on}}",
  "{WHAT}": "{{record.summary}}",
  "{NAME}": "{{record.person_user_id.name}}",
  "{DAY}": "{{record.anchor_date}}",
  "{TASK}": "{{record.title}}",
  "{GROUP}": "{{record.group_name}}",
  "{DUE}": "{{record.due_on}}",
  "{APP}": "{{appName}}",
};
const fill = (text: string) => text.replace(/\{[A-Z]+\}/g, (mark) => MARKS[mark] ?? mark);

const EN: RuleMailWords = {
  mails: {
    "hr-policy-to-read": {
      name: "A policy to read",
      subject: "Please read: {POLICY}, version {V}",
      preheader: "A company policy has a new version.",
      heading: "{POLICY}, version {V}",
      intro: "When you have read it, choose “I've read this” at the end of the page.",
      facts: { on: "Published", what: "What changed" },
      button: "Read the policy",
      why: "Why you got this: everyone here is asked to read the company's policies.",
    },
    "hr-first-day": {
      name: "Welcome, your first day",
      subject: "Welcome, {NAME}. It's your first day.",
      preheader: "Your Checklist has your first weeks.",
      heading: "Welcome, {NAME}",
      intro: "Today is {DAY}. Your Checklist has the tasks for your first weeks, and who does each one with you.",
      facts: {},
      button: "Open your Checklist",
      why: "Why you got this: today is your first day.",
    },
    "hr-task-assigned": {
      name: "A task for you",
      subject: "A task for you: {TASK}",
      preheader: "Due {DUE}. It's on the checklist.",
      heading: "A task is assigned to you",
      intro: "It's on the checklist, and it's yours to do.",
      facts: { task: "Task", group: "Group", due: "Due" },
      button: "Open the task",
      why: "Why you got this: a checklist task is assigned to you.",
    },
  },
  footer: "{APP} · People Ops",
};

const DE: RuleMailWords = {
  mails: {
    "hr-policy-to-read": { name: "Eine Richtlinie zum Lesen", subject: "Bitte lesen: {POLICY}, Version {V}", preheader: "Eine Richtlinie des Unternehmens hat eine neue Version.", heading: "{POLICY}, Version {V}", intro: "Wenn Sie sie gelesen haben, wählen Sie am Ende der Seite „Ich habe das gelesen“.", facts: { on: "Veröffentlicht", what: "Was sich geändert hat" }, button: "Richtlinie lesen", why: "Warum Sie diese E-Mail erhalten: Alle hier werden gebeten, die Richtlinien des Unternehmens zu lesen." },
    "hr-first-day": { name: "Willkommen, Ihr erster Tag", subject: "Willkommen, {NAME}. Heute ist Ihr erster Tag.", preheader: "Ihre Checkliste begleitet Sie durch die ersten Wochen.", heading: "Willkommen, {NAME}", intro: "Heute ist {DAY}. Ihre Checkliste enthält die Aufgaben Ihrer ersten Wochen und zeigt, wer sie jeweils mit Ihnen erledigt.", facts: {}, button: "Checkliste öffnen", why: "Warum Sie diese E-Mail erhalten: Heute ist Ihr erster Tag." },
    "hr-task-assigned": { name: "Eine Aufgabe für Sie", subject: "Eine Aufgabe für Sie: {TASK}", preheader: "Fällig am {DUE}. Die Aufgabe steht auf der Checkliste.", heading: "Ihnen wurde eine Aufgabe zugewiesen", intro: "Die Aufgabe steht auf der Checkliste, und Sie sind dafür zuständig.", facts: { task: "Aufgabe", group: "Gruppe", due: "Fällig" }, button: "Aufgabe öffnen", why: "Warum Sie diese E-Mail erhalten: Ihnen wurde eine Aufgabe einer Checkliste zugewiesen." },
  },
  footer: "{APP} · People Ops",
};

const FR: RuleMailWords = {
  mails: {
    "hr-policy-to-read": { name: "Une politique à lire", subject: "À lire : {POLICY}, version {V}", preheader: "Une politique de l’entreprise a une nouvelle version.", heading: "{POLICY}, version {V}", intro: "Une fois la politique lue, choisissez « Je l’ai lu » en bas de la page.", facts: { on: "Publiée", what: "Ce qui change" }, button: "Lire la politique", why: "Pourquoi vous recevez ceci : chaque personne ici est invitée à lire les politiques de l’entreprise." },
    "hr-first-day": { name: "Bienvenue, votre premier jour", subject: "Bienvenue, {NAME}. C’est votre premier jour.", preheader: "Votre liste de tâches couvre vos premières semaines.", heading: "Bienvenue, {NAME}", intro: "Nous sommes le {DAY}. Votre liste de tâches présente le travail de vos premières semaines, et qui vous accompagne pour chaque tâche.", facts: {}, button: "Ouvrir votre liste de tâches", why: "Pourquoi vous recevez ceci : c’est votre premier jour." },
    "hr-task-assigned": { name: "Une tâche pour vous", subject: "Une tâche pour vous : {TASK}", preheader: "Pour le {DUE}. Elle figure sur la liste de tâches.", heading: "Une tâche vous est confiée", intro: "Elle figure sur la liste de tâches, et c’est à vous de la réaliser.", facts: { task: "Tâche", group: "Groupe", due: "Pour le" }, button: "Ouvrir la tâche", why: "Pourquoi vous recevez ceci : une tâche vous est confiée dans une liste de tâches." },
  },
  footer: "{APP} · People Ops",
};

const DA: RuleMailWords = {
  mails: {
    "hr-policy-to-read": { name: "En politik at læse", subject: "Læs venligst: {POLICY}, version {V}", preheader: "En af virksomhedens politikker har en ny version.", heading: "{POLICY}, version {V}", intro: "Når du har læst den, så vælg “Jeg har læst den” nederst på siden.", facts: { on: "Offentliggjort", what: "Hvad er ændret" }, button: "Læs politikken", why: "Hvorfor du får dette: alle her bliver bedt om at læse virksomhedens politikker." },
    "hr-first-day": { name: "Velkommen, din første dag", subject: "Velkommen, {NAME}. Det er din første dag.", preheader: "Din tjekliste guider dig gennem de første uger.", heading: "Velkommen, {NAME}", intro: "I dag er det {DAY}. Din tjekliste har opgaverne for dine første uger, og hvem der gør hver af dem sammen med dig.", facts: {}, button: "Åbn din tjekliste", why: "Hvorfor du får dette: i dag er din første dag." },
    "hr-task-assigned": { name: "En opgave til dig", subject: "En opgave til dig: {TASK}", preheader: "Frist: {DUE}. Den står på tjeklisten.", heading: "Du har fået tildelt en opgave", intro: "Den står på tjeklisten, og det er dig, der skal udføre den.", facts: { task: "Opgave", group: "Gruppe", due: "Frist" }, button: "Åbn opgaven", why: "Hvorfor du får dette: du har fået tildelt en opgave på en tjekliste." },
  },
  footer: "{APP} · People Ops",
};

const CS: RuleMailWords = {
  mails: {
    "hr-policy-to-read": { name: "Směrnice k přečtení", subject: "Přečtěte si prosím: {POLICY}, verze {V}", preheader: "Firemní směrnice má novou verzi.", heading: "{POLICY}, verze {V}", intro: "Až ji přečtete, zvolte na konci stránky „Přečteno“.", facts: { on: "Zveřejněno", what: "Co se změnilo" }, button: "Přečíst směrnici", why: "Proč tento e-mail dostáváte: všichni zde jsou požádáni, aby si přečetli firemní směrnice." },
    "hr-first-day": { name: "Vítejte, váš první den", subject: "Vítejte, {NAME}. Dnes je váš první den.", preheader: "Váš kontrolní seznam vás provede prvními týdny.", heading: "Vítejte, {NAME}", intro: "Dnes je {DAY}. Ve vašem kontrolním seznamu najdete úkoly na první týdny a u každého z nich, kdo ho dělá s vámi.", facts: {}, button: "Otevřít kontrolní seznam", why: "Proč tento e-mail dostáváte: dnes je váš první den." },
    "hr-task-assigned": { name: "Úkol pro vás", subject: "Úkol pro vás: {TASK}", preheader: "Termín {DUE}. Je na kontrolním seznamu.", heading: "Byl vám přidělen úkol", intro: "Je na kontrolním seznamu a máte ho na starosti vy.", facts: { task: "Úkol", group: "Skupina", due: "Termín" }, button: "Otevřít úkol", why: "Proč tento e-mail dostáváte: byl vám přidělen úkol z kontrolního seznamu." },
  },
  footer: "{APP} · People Ops",
};

const AR: RuleMailWords = {
  mails: {
    "hr-policy-to-read": { name: "سياسة للقراءة", subject: "يُرجى القراءة: {POLICY}، الإصدار {V}", preheader: "لإحدى سياسات الشركة إصدار جديد.", heading: "{POLICY}، الإصدار {V}", intro: "بعد قراءتها، اختر «قرأته» في آخر الصفحة.", facts: { on: "تاريخ النشر", what: "ما الذي تغيّر" }, button: "قراءة السياسة", why: "لماذا وصلتك هذه الرسالة: يُطلب من الجميع هنا قراءة سياسات الشركة." },
    "hr-first-day": { name: "مرحبًا، يومك الأول", subject: "مرحبًا {NAME}. اليوم هو يومك الأول.", preheader: "قائمة مهامك تغطي أسابيعك الأولى.", heading: "مرحبًا {NAME}", intro: "اليوم هو {DAY}. تضم قائمة مهامك ما عليك في أسابيعك الأولى، ومن يرافقك في كل مهمة.", facts: {}, button: "فتح قائمة مهامك", why: "لماذا وصلتك هذه الرسالة: اليوم هو يومك الأول." },
    "hr-task-assigned": { name: "مهمة لك", subject: "مهمة لك: {TASK}", preheader: "موعدها {DUE}. وهي مدرجة في قائمة المهام.", heading: "أُسندت إليك مهمة", intro: "هذه المهمة مدرجة في قائمة المهام، وتنفيذها مسند إليك.", facts: { task: "المهمة", group: "المجموعة", due: "الموعد" }, button: "فتح المهمة", why: "لماذا وصلتك هذه الرسالة: أُسندت إليك مهمة في قائمة مهام." },
  },
  footer: "{APP} · People Ops",
};

const ZH_CN: RuleMailWords = {
  mails: {
    "hr-policy-to-read": { name: "待阅读的制度", subject: "请阅读：{POLICY}，第 {V} 版", preheader: "公司的一项制度有了新版本。", heading: "{POLICY}，第 {V} 版", intro: "读完后，请在页面底部选择“我已阅读”。", facts: { on: "发布日期", what: "变更内容" }, button: "阅读制度", why: "您收到此邮件的原因：这里的每个人都需要阅读公司的制度。" },
    "hr-first-day": { name: "欢迎，您的第一天", subject: "欢迎，{NAME}。今天是您的第一天。", preheader: "您的清单包含您最初几周的安排。", heading: "欢迎，{NAME}", intro: "今天是 {DAY}。您的清单列出了最初几周的任务，以及每项任务由谁陪您完成。", facts: {}, button: "打开您的清单", why: "您收到此邮件的原因：今天是您的第一天。" },
    "hr-task-assigned": { name: "给您的任务", subject: "给您的任务：{TASK}", preheader: "截止 {DUE}。它在清单上。", heading: "有一项任务分配给了您", intro: "它在清单上，由您完成。", facts: { task: "任务", group: "分组", due: "截止" }, button: "打开任务", why: "您收到此邮件的原因：清单上的一项任务分配给了您。" },
  },
  footer: "{APP} · People Ops",
};

const ZH_TW: RuleMailWords = {
  mails: {
    "hr-policy-to-read": { name: "待閱讀的規章", subject: "請閱讀：{POLICY}，第 {V} 版", preheader: "公司的一項規章有了新版本。", heading: "{POLICY}，第 {V} 版", intro: "讀完後，請在頁面底部選擇「我已閱讀」。", facts: { on: "發布日期", what: "變更內容" }, button: "閱讀規章", why: "您收到此郵件的原因：這裡的每個人都需要閱讀公司的規章。" },
    "hr-first-day": { name: "歡迎，您的第一天", subject: "歡迎，{NAME}。今天是您的第一天。", preheader: "您的清單包含您最初幾週的安排。", heading: "歡迎，{NAME}", intro: "今天是 {DAY}。您的清單列出了最初幾週的任務，以及每項任務由誰陪您完成。", facts: {}, button: "開啟您的清單", why: "您收到此郵件的原因：今天是您的第一天。" },
    "hr-task-assigned": { name: "給您的任務", subject: "給您的任務：{TASK}", preheader: "截止 {DUE}。它在清單上。", heading: "有一項任務指派給了您", intro: "它在清單上，由您完成。", facts: { task: "任務", group: "分組", due: "截止" }, button: "開啟任務", why: "您收到此郵件的原因：清單上的一項任務指派給了您。" },
  },
  footer: "{APP} · People Ops",
};

export function ruleMailWords(): Record<Tag, RuleMailWords> {
  return { "en-US": EN, "de-DE": DE, "fr-FR": FR, "da-DK": DA, "cs-CZ": CS, "ar-EG": AR, "zh-CN": ZH_CN, "zh-TW": ZH_TW };
}

type Block = { block: string; id: string; data: Record<string, unknown>; showWhen?: { var: string } };
const para = (id: string, text: string): Block => ({ block: "email.text", id, data: { paras: [fill(text)] } });
const heading = (text: string): Block => ({ block: "email.heading", id: "heading", data: { text: fill(text) } });
/** Left out for somebody the row has no address for, never sent dead. */
const OPEN = (label: string): Block => ({ block: "email.button", id: "open", data: { label: fill(label), url: "{{recordUrl}}" }, showWhen: { var: "recordUrl" } });
const facts = (rows: [string, string][]): Block => ({
  block: "email.tax-breakdown",
  id: "facts",
  data: { lines: rows.map(([label, amount]) => ({ label: fill(label), amount: fill(amount) })) },
});

function blocks(mail: RuleMail, w: RuleMailWords): Block[] {
  const m = w.mails[mail];
  switch (mail) {
    case "hr-policy-to-read":
      return [
        heading(m.heading),
        facts([[m.facts["on"]!, "{ON}"]]),
        // What changed is the version's own note, when HR wrote one.
        { ...facts([[m.facts["what"]!, "{WHAT}"]]), id: "what", showWhen: { var: "record.summary" } },
        para("read", m.intro),
        OPEN(m.button),
        para("why", m.why),
      ];
    case "hr-first-day":
      return [heading(m.heading), para("intro", m.intro), OPEN(m.button), para("why", m.why)];
    case "hr-task-assigned":
      return [heading(m.heading), para("intro", m.intro), facts([[m.facts["task"]!, "{TASK}"], [m.facts["group"]!, "{GROUP}"], [m.facts["due"]!, "{DUE}"]]), OPEN(m.button), para("why", m.why)];
  }
}

export function ruleLayout(mail: RuleMail, tag: Tag) {
  const w = ruleMailWords()[tag];
  const m = w.mails[mail];
  return { subject: fill(m.subject), preheader: fill(m.preheader), blocks: blocks(mail, w), footer: fill(w.footer) };
}
