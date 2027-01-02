# People Ops

The leave and people desk for a small company, installed into
[Adminium](https://adminium.dev). Employees see what they have left, ask for
time off and report sick from their phone; managers decide from the desk; HR
sets up places, patterns and leave rules and closes the year. Your own database
holds the records, and Adminium counts every day, balance and status on the
server, never in the browser.

The demo is dressed as **Foundry**, a fictional design and manufacturing
company in Sheffield and Hamburg with 48 people and 455 requests, its clock held
at Tuesday 17 November 2026.

**Live demo → [adminium.dev/demo/people-ops](https://adminium.dev/demo/people-ops)**

## What it needs

- Adminium **0.4.34** or later, on SQLite, Postgres or MySQL.
- A working mail setup in Adminium, for the 20 e-mails.
- Nothing else. Two add-ons are offered at install:

| Add-on | Offered | What it adds | Without it |
|---|---|---|---|
| **Holiday calendars** | ticked | Each place's public holidays, from its country's calendar. | Public holidays are entered by hand. |
| **Staff rota and time clock** | not ticked | The rota shows that somebody is away, and when: never why. Needs 1.0.69 or later. | Whoever makes the rota learns of leave in another way. |

## What it does

**For employees**, each signed in with a staff account that opens only the
desk (people with no company mailbox get a printed sign-in slip):

- See what they have left this year and next.
- Ask for time off while the working days are counted for their place and work
  pattern.
- Report sick in two taps, without giving a reason.
- See who is away, but never why.
- Keep their own details up to date, read company documents and follow their
  first weeks.

**For managers:** they are told when a request arrives, see who else is off on
those days, and decide from the desk. A request has one or two fixed steps, and
who may decide is worked out at that moment: the manager, whoever covers for
them that day, or HR. A manager reaches their direct reports and the people
they cover for, and no further.

**For HR:** setup of places and their public holidays, teams and positions,
work patterns, leave rules for each group of people, and opening balances
brought in from a file. A balance is dated lots of days, used oldest first.
Closing the year is previewed, then applied one person at a time; days lapse
only after a notice sent in good time. HR also runs joining and leaving
checklists, a leaver's statement of days, a confidential documents area, and a
leave report for whoever runs your wages. Every export is logged.

**Five roles** come with it: New starter, Employee, Manager, HR and
Confidential records. Each is limited by Adminium on the server.

**Leave rules** start from presets for England and Wales, Germany, France,
Denmark, Czechia and the United States. Each is a starting point to check with
your adviser, and each lists what it does not model. None works out holiday pay or statutory sick pay.

**Eight languages:** English, German, French, Danish, Czech, Egyptian Arabic
(right to left), and Simplified and Traditional Chinese.

## What it does not do

No payroll, rota, time clock, reviews, recruiting, expenses or e-signature. The
app holds no pay, bank, tax or national ID numbers and no diagnosis.
Confidential documents are restricted and every opening is logged, but the top
administrator can technically open them.

## Points to check

In Adminium, under **Admin**, the app lists 20 points: where employment law, data
protection or the wages office may ask something of a company like yours, what
the app does, why it can matter and what we chose. Among them: the works council,
who learns that somebody is sick, days that lapse at the end of the year, how
long things are kept, and unused days in the United States. Each says whether to
ask a lawyer or a tax adviser. They are product research, not legal advice, and
nothing is blocked while one is open.

## Installing it

Install People Ops from Adminium's app catalog and choose the database it
should use. Adminium creates its 43 `hr_*` tables, two console pages (Overview
and Departments), the five roles and the e-mails. Tick sample data at the
install step to start with Foundry, or leave it off to start
empty: the five types of leave are there either way.

Once installed, the desk opens at `/a/hr/` inside Adminium.

**Coming from the old example.** The earlier version of this repo was a
standalone demo that saved nothing. 0.2.0 replaces it: the app now installs
into Adminium, on tables of its own. There is nothing to update from.

**Updating to 0.2.4.** Update Adminium to 0.4.34 first. The app then
updates in place from 0.2.0 on and keeps every row; the update asks nothing.

- **Without the sample, one thing to do afterwards.** Until now the types of leave
  (annual, sick, parental, unpaid and time in lieu) came only with the sample
  data. A company that started empty, or removed the sample, had none, so nobody
  there could ask for time off or report sick. Open **Leave rules** on HR's desk
  once: if any are missing, the page says so, and **Add them** makes them. A new
  install now brings them itself. Do this before adding the sample, too: its
  requests need the types to be there. And if you remove a sample that was added
  before this update, it takes its types of leave with it: open **Leave rules**
  afterwards and press **Add them** again.
- **New:** 20 points to check, in Adminium under **Admin**.
- **New:** when somebody was sick on booked time off, HR gives those days back
  from the sick report. **Follow-ups** lists them.

**Updating to 0.2.3.** 0.2.3 needs Adminium 0.4.31 or later. It updates an
install from 0.2.0 on in place and keeps every row; requests get one hidden
column. New: with the **Staff rota** add-on connected, the rota shows that
somebody is away, and from when until when. It never learns why, and never
whether it is sickness. Time off approved before the add-on was connected is
not brought over. While the add-on is switched off, leave and sick reports go on
here, and the days arrive once it is on again. Only days the rota already has
can't be changed until then: a sickness it knows of can't be made longer or
ended. Leave taken back while the add-on is disconnected altogether stays in the
rota. Whoever makes the rota takes it out there: they open the person and press
**Take back** beside the days.

**If you already have Staff rota, update it first,** to 1.0.69 or later, and
People after it. An older one lets whoever plans or leads a place read when an
absence was written and which ones were taken back, and a sickness that is
written day by day can be told from a holiday by that.

## Local development

```bash
npm install
npm run dev
```

Then open the URL Vite prints (default http://localhost:5173). It runs the
demo: the desk over a copy of Foundry held in the page, which keeps nothing.

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server (the demo). |
| `npm run build` | Type-check and build to `dist/`. |
| `npm run build:demo` | Build the website's demo, at base `/demo/people-ops/app/`. |
| `npm run build:surface` | Build the staff desk Adminium serves (`dist-surface/`). |
| `npm run manifest` | Write `manifest.json` from `src/manifest/`. |
| `npm run manifest:check` | Check `manifest.json` with Adminium's validator. |
| `npm run sample` | Write the sample in `seeds/`. |
| `npm test` | Run the unit tests. |
| `npm run contract` | Run the contract tests against a built Adminium. |

The contract tests install the app on a real server and drive it as each role.
They need a built Adminium checkout and a built add-ons checkout. SQLite always
runs. Postgres and MySQL run when their URLs are set:

```bash
ADMINIUM_REPO=../adminium ADD_ONS_REPO=../add-ons \
TEST_POSTGRES_URL=postgres://… TEST_MYSQL_URL=mysql://… \
npm run contract
```

## Project structure

```
manifest.json  what Adminium installs (written from src/manifest/)
seeds/         the Foundry sample
src/
  manifest/    the tables and rules, pages, roles and e-mails
  desk/        the desk: employees, managers and HR
  demo/        the in-page company the demo runs on, and the demo card's words
  leave-core/  Adminium's day counting, vendored so the demo counts the same
  sample/      the sample's figures
  contract/    the contract tests
  testing/     Adminium's manifest validator, vendored for the tests
  i18n/        the eight locales
public/fonts/  the app's fonts (woff2)
```

## License

[MIT](LICENSE) © 2026 People Ops. A demo shipped with Adminium.

## Building on this app with a coding agent

The Adminium skills teach Claude Code, Codex and other agents to build and change an app:
`npx skills add Adminiumjs/skills` — https://github.com/Adminiumjs/skills
