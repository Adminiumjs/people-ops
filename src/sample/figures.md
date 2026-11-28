# Foundry sample — the figures (written by gen.py; do not edit)

Every figure below comes from `designs/plan-81/foundry-data.js`. The last column names the export or helper that yields it. `check.mjs` works them again from the rows.
Units are thousandths of a day in the module; this page shows them as days.

## Company, clock and counts

| Figure | Value | From |
|---|---|---|
| Clock | Tue 17 Nov 2026 · 9:40 AM, Europe/London | `NOW` |
| People | 48 (46 active, 1 joining, 1 leaving) | `OVERVIEW` |
| By place | Sheffield 34 · Hamburg 10 · Remote (England) 4 | `OVERVIEW.byLocation` |
| By department | Design 13 · Workshop 17 · Operations 12 · People 3 · Finance 3 | `OVERVIEW.byDepartment` |
| Top of the tree | Arthur Boone, Managing Director | `PEOPLE` |
| Deepest level (Arthur is level 1) | 4 | `PEOPLE` (`mgr`) |
| Largest span | Sam Whitfield, 8 reports | `PEOPLE` (`reports`) |
| Requests in the sample | 455 | `REQUESTS` |
| Next request code | LR-1456 | `NEXT_CODE` |
| Day rows | 2514 | `LEAVE_DAYS` |
| Lots | 81 | `LOTS` |
| Ledger entries | 82 | `ENTRIES` |
| Requests by state | pending 17 · hr 1 · change 1 · approved 18 · taken 413 · reported 1 · declined 1 · cancelled 2 · withdrawn 1 | `REQUESTS` |

## Overview (screens 1 and 18, console P5)

| KPI | Value | From |
|---|---|---|
| Away today | 3 (Felix Braun, Elif Demir, Hana Kolarova). Colleagues see only "Away" | `OVERVIEW.awayToday`, `awayFor` |
| Waiting for a decision | 19: 17 at a manager, 1 at HR, 1 change | `OVERVIEW` |
| Annual leave taken in 2026 | 887 days | `OVERVIEW` |
| Annual leave booked, not yet taken | 51.5 days | `OVERVIEW` |
| Annual leave waiting for a decision | 66.5 days | `OVERVIEW` |
| Contested days | 10 ask, 2 places (Workshop) | `contested` |
| Policy waiting to be read | 9 people | `HANDBOOK` |

| Team | People | Annual leave taken 2026 |
|---|---|---|
| Design | 13 | 253.5 days |
| Workshop | 17 | 307.5 days |
| Operations | 12 | 223 days |
| People | 3 | not shown (group under 5) |
| Finance | 3 | not shown (group under 5) |

## Personas

| Persona | Annual 2026: granted + carried | Taken | Booked | Waiting | Left | Next time off |
|---|---|---|---|---|---|---|
| Maya Torres | 28 days | 25 days | 0 days | 0 days | 3 days | Mon 15 Feb |
| Jonas Wilde | 28 days | 24 days | 0 days | 0 days | 4 days | Mon 8 Feb |
| Priya Nair | 25 days | 18 days | 4 days | 0 days | 3 days | Mon 21 Dec |

| Figure | Value | From |
|---|---|---|
| Maya's lots 2026 | statutory 20, left 0 · extra 8, left 3 | `lotsFor` |
| Maya 2027 (opened by the February week) | 23 days left after 5 days booked | `balance` |
| Maya's demo booking | Tue 22 to Thu 24 Dec: 3 days, leaves 0 of 2026 | `countDays` |
| Jonas's reports | 8: 5 in England, 3 in Germany (Maya Torres, Dana Okafor, Iris Chen, Leo Marchetti, Sana Qureshi, Felix Braun, Wren Kowalski, Lotte Behrens) | `PERSONAS` |
| Jonas's Approvals | LR-1439 Sana Qureshi, LR-1446 Dana Okafor, LR-1452 Wren Kowalski | `deciders` |
| Priya's Approvals | LR-1443 Tom Alvarez, LR-1453 Joanna Thackray | `deciders` |

## Story 1: Christmas, 10 ask, 2 places (screen 12, Contested days)

Workshop limit: 2 away, 2 places left. Requests close on Fri 20 Nov 2026. Only approved leave takes a place. Yielded by `contested('2026-12-21', '2026-12-31', 'workshop')`.

| Code | Who | Place | Asked | Dates | Days | Not counted | Balance after | Off last year |
|---|---|---|---|---|---|---|---|---|
| LR-1419 | Kofi Mensah | Sheffield | Mon 12 Oct | Mon 21 Dec to Thu 24 Dec | 4 | none | 4 of 2026 | yes |
| LR-1421 | Rosa Delgado | Sheffield | Tue 13 Oct | Mon 21 Dec to Thu 31 Dec | 7 | Fri 25 Dec (Christmas Day); Mon 28 Dec (Boxing Day (substitute day)) | 2 of 2026 | yes |
| LR-1423 | Jules Perrin | Hamburg | Wed 14 Oct | Mon 21 Dec to Thu 31 Dec | 8 | Fri 25 Dec (Erster Weihnachtstag) | 2 of 2026 | no |
| LR-1427 | Anya Sokolova | Sheffield | Mon 19 Oct | Mon 28 Dec to Thu 31 Dec | 3 | Mon 28 Dec (Boxing Day (substitute day)) | 5 of 2026 | no |
| LR-1428 | Bea Fontaine | Hamburg | Tue 20 Oct | Mon 28 Dec to Thu 31 Dec | 4 | none | 4 of 2026 | yes |
| LR-1435 | Marcus Reed | Sheffield | Tue 27 Oct | Wed 23 Dec to Wed 30 Dec | 4 | Fri 25 Dec (Christmas Day); Mon 28 Dec (Boxing Day (substitute day)) | 7 of 2026 | yes |
| LR-1440 | Omar Haddad | Sheffield | Mon 2 Nov | Tue 22 Dec to Thu 24 Dec | 3 | none | 3 of 2026 | yes |
| LR-1442 | Mateusz Wrona | Sheffield | Wed 4 Nov | Mon 21 Dec to Wed 23 Dec | 3 | none | 1 of 2026 | no |
| LR-1445 | Thandi Mokoena | Sheffield | Mon 9 Nov | Tue 29 Dec to Tue 5 Jan | 5 | Fri 1 Jan (New Year's Day) | 2 of 2026 + 23 of 2027 | no |
| LR-1447 | Declan Furey | Sheffield | Thu 12 Nov | Thu 24 Dec to Thu 31 Dec | 4 | Fri 25 Dec (Christmas Day); Mon 28 Dec (Boxing Day (substitute day)) | 1 of 2026 | no |

- **Mon 28 Dec 2026** is Boxing Day (substitute day) in Sheffield and a working day in Hamburg.
- Same dates, different count: Rosa (Sheffield) 7 and Jules (Hamburg) 8 for Mon 21 to Thu 31 Dec; Anya (Sheffield) 3 and Bea (Hamburg) 4 for Mon 28 to Thu 31 Dec.
- One request crosses the year: LR-1445 Thandi Mokoena, Tue 29 Dec to Tue 5 Jan 2027: 3 from the 2026 lot and 2 from the 2027 lot. One decision.
- Every one of the ten is decided by Henrik: as manager for Henrik's own reports, and as cover for Elif's.

## Stories 2 to 4: Tom, the sick report, Elif

| Figure | Value | From |
|---|---|---|
| Tom's request | LR-1443, Mon 7 Dec to Fri 18 Dec, 10 days. Sam approved Fri 6 Nov. Waits at HR: Priya Nair, Joanna Thackray | `deciders` |
| Tom's balance after | 2 days | `balance` |
| Reported sick this morning | LR-1454, Felix Braun, at 07:12, no end date yet. Told: Jonas Wilde. Colleagues see "Away", with no type and no return date | `deciders`, `awayFor` |
| Elif away | Mon 16 to Fri 27 Nov. Henrik decides for Elif's team. Kofi is not Elif's cover | `COVERS`, `deciders` |
| Sickness in Elif's team during the cover | Omar, Mon 16 Nov. Henrik (cover) sees "Away", not the type. HR holds it | `canSee` |
| A request that waited | LR-1446 Dana Okafor, 4 working days. Now: Jonas Wilde, Arthur Boone | `deciders` |

## Story 5: Maya's three days

- Maya has **3 days of 2026 left**. They are extra-tier days: statutory days are used first.
- The notice is **due**: NOT-0046. The last day it could go in good time (90 days) for **Thu 31 Dec 2026** was **Fri 2 Oct 2026**, so her days cannot lapse at the year end; after it they are held, and lapse only 90 days after a fresh notice.
- Why it is due: Three days came back when Jonas agreed to Maya's cancelling LR-1306 on Mon 9 Nov, after the 1 Sep notice round.
- Today Maya sits in the year close under "Cannot lapse: no notice". Yielded by `balance`, `lotsFor`, `yearClose`, `NOTICES`.

## Story 6: Noa and Owen (screens 7, 15)

| Figure | Value | From |
|---|---|---|
| Noa starts | Mon 23 Nov 2026 | `PEOPLE` |
| Noa's mailbox | None. Sign-in name `noa.lindqvist`, printed slip | `PEOPLE` (`email`, `signIn`) |
| Noa's checklist | 3 of 8 done | `CHECKLISTS` |
| Noa's 2026 days | 2.67 days (25 × 39/365) | `balance` |
| Owen started | Mon 2 Nov 2026, now in week 3 | `PEOPLE` |
| Owen's checklist | 6 of 8 done. Due today: Own the Tuesday dispatch run | `CHECKLISTS` |
| Owen's 2026 days | 4.11 days (25 × 60/365) | `balance` |

## Story 7: The leaver (screen 16)

Callum Priestley, Sheffield. Last day **Fri 27 Nov 2026**. Yielded by `leaverStatement('callum')`. Neutral lines only.

| Line | Days |
|---|---|
| Earned to Fri 27 Nov | 29.93 |
| Carried from 2025 | 2 |
| Taken, public holidays included | 27 |
| Difference | 4.93 |

Taken is 21 annual and 6 public holidays. Earned is (25 + 8) × 331/365. The leaving run closes LR-1399 (approved days after the last day).

## Story 8: The policy waiting to be read (screens 6, 17)

Time off policy, version 3, published Mon 9 Nov. Read by 38 of 47. **Waiting for 9:** Felix Braun, Wren Kowalski, Kofi Mensah, Marcus Reed, Omar Haddad, Gethin Bevan, Tobias Harms, Ines Falk, Piotr Zielak. Noa reads it on the first day, so Noa is outside this round.

## Story 9: The right-to-work document (screen 17)

DOC-059, Hamid Sadeghi, expires **Fri 22 Jan 2027**. Seen only by the Confidential role, which only Priya holds. `canSee(viewer, person, 'document:confidential')`.

## Story 10: The proof cases (F7, F8, F12)

| Case | Figure | From |
|---|---|---|
| German joiner: Sibel Aydin, 1 Sep 2026 | Statutory 6.67 rounds up to **7**, extra **2.67**, total **9.67** (a straight line gives 9.33) | `entitlement`, `deEntitlement` |
| UK part-timer: Adaeze Nwosu, Tue/Wed/Thu | (25 + 8) × 3/5 = **19.8**. One public holiday falls on Adaeze's days, so 18.8 are Adaeze's to book. Floor 16.8 | `entitlement`, `countDays` |
| UK part-timer: Mihai Cernat, Mon/Thu/Fri | The same **19.8**. Eight public holidays fall on Mihai's days, so 11.8 are Mihai's to book. Floor 16.8 | `entitlement`, `countDays` |
| German part-timer: Ines Falk, Mon/Tue/Wed | 28 × 3/5 = **16.8** (12 statutory + 4.8 extra) | `entitlement` |
| Pattern change: Luca Ferrante, 5 to 3 days on 1 Jul | 14 + 8.4 = **22.4**. Never 28, never 16.8 | `lotsFor` |

| F7 worked case | Statutory | Extra | Total |
|---|---|---|---|
| Joins 1 Jun | 20 | 4.67 | 24.67 |
| Joins 1 Sep | 7 | 2.67 | 9.67 |
| Joins 1 Aug | 8.33 | 3.33 | 11.67 |
| Leaves 31 Aug, long-serving | 20 | 5.33 | 25.33 |
| Leaves 31 Mar | 5 | 2 | 7 |

## Year close preview, 2026 (screen 24)

| Group | People | Days | Who |
|---|---|---|---|
| Carries over | 30 | 89.38 | Arthur Boone, Jonas Wilde, Henrik Voss, Priya Nair, Sam Whitfield, Dana Okafor, Leo Marchetti, Sana Qureshi, Wren Kowalski, Elif Demir, Kofi Mensah, Rosa Delgado, Anya Sokolova, Omar Haddad, Tom Alvarez, Nadia Petrova, Yuki Tanaka, Owen Gallagher, Noa Lindqvist, Mateusz Wrona, Thandi Mokoena, Declan Furey, Aisling Moran, Hamid Sadeghi, Chloe Ashworth, Meera Kurup, Joanna Thackray, Adaeze Nwosu, Imran Baig, Mihai Cernat |
| Would lapse, notice proven | 10 | 25.87 | Jules Perrin, Marcus Reed, Bea Fontaine, Grace Liu, Greta Köhler, Lotte Behrens, Tobias Harms, Sibel Aydin, Luca Ferrante, Ines Falk |
| Cannot lapse: no notice | 2 | 7 | Maya Torres, Gethin Bevan |
| Cannot lapse: away | 3 | 9 | Iris Chen, Felix Braun, Hana Kolarova |

45 people hold 156.25 days: 114.38 days carry, 41.87 days above what carries. 2 have nothing left. 1 leaves before the close and is handled by the leaving run.

Notices log for 2026: 34 seen, 9 sent and never seen, 1 failed (Gethin Bevan, bounced), 1 due (Maya).

## Every person's 2026 balance

| Person | Place | Pattern | Granted | Carried | Taken | Booked | Waiting | Lapsed | Left |
|---|---|---|---|---|---|---|---|---|---|
| Arthur Boone | Sheffield | Monday to Friday | 25 | 0 | 16 | 4 | 0 | 0 | 5 |
| Jonas Wilde | Sheffield | Monday to Friday | 25 | 3 | 24 | 0 | 0 | 0 | 4 |
| Henrik Voss | Sheffield | Monday to Friday | 25 | 1 | 24 | 0 | 0 | 0 | 2 |
| Priya Nair | Sheffield | Monday to Friday | 25 | 0 | 18 | 4 | 0 | 0 | 3 |
| Sam Whitfield | Sheffield | Monday to Friday | 25 | 2 | 26 | 0 | 0 | 0 | 1 |
| Maya Torres | Hamburg | Monday to Friday | 28 | 0 | 25 | 0 | 0 | 0 | 3 |
| Dana Okafor | Sheffield | Monday to Friday | 25 | 2 | 20 | 0 | 5 | 0 | 2 |
| Iris Chen | Hamburg | Monday to Friday | 28 | 0 | 21 | 4 | 0 | 0 | 3 |
| Leo Marchetti | Remote (England) | Monday to Friday | 25 | 5 | 22 | 3 | 0 | 0 | 5 |
| Sana Qureshi | Sheffield | Monday to Friday | 25 | 0 | 20 | 2 | 0 | 0 | 3 |
| Felix Braun | Remote (England) | Monday to Friday | 25 | 0 | 18 | 0 | 0 | 0 | 7 |
| Wren Kowalski | Sheffield | Monday to Friday | 25 | 0 | 22 | 0 | 0 | 0 | 3 |
| Elif Demir | Sheffield | Monday to Friday | 25 | 0 | 15.5 | 8.5 | 0 | 0 | 1 |
| Kofi Mensah | Sheffield | Monday to Friday | 25 | 1 | 18 | 0 | 4 | 0 | 4 |
| Rosa Delgado | Sheffield | Monday to Friday | 25 | 2 | 18 | 0 | 7 | 0 | 2 |
| Jules Perrin | Hamburg | Monday to Friday | 28 | 0 | 18 | 0 | 8 | 0 | 2 |
| Anya Sokolova | Sheffield | Monday to Friday | 25 | 0 | 17 | 0 | 3 | 0 | 5 |
| Marcus Reed | Sheffield | Monday to Friday | 25 | 3 | 16 | 0 | 4 | 1 | 7 |
| Bea Fontaine | Hamburg | Monday to Friday | 28 | 0 | 20 | 0 | 4 | 0 | 4 |
| Omar Haddad | Sheffield | Monday to Friday | 25 | 0 | 19 | 0 | 3 | 0 | 3 |
| Tom Alvarez | Sheffield | Monday to Friday | 25 | 2 | 15 | 0 | 10 | 0 | 2 |
| Grace Liu | Sheffield | Monday to Friday | 25 | 1 | 18 | 2 | 0 | 0 | 6 |
| Nadia Petrova | Sheffield | Monday to Friday | 25 | 1 | 17 | 5 | 0 | 0 | 4 |
| Yuki Tanaka | Remote (England) | Monday to Friday | 25 | 0 | 18 | 2 | 0 | 0 | 5 |
| Owen Gallagher | Sheffield | Monday to Friday | 4.11 | 0 | 0 | 0 | 0 | 0 | 4.11 |
| Noa Lindqvist | Sheffield | Monday to Friday | 2.67 | 0 | 0 | 0 | 0 | 0 | 2.67 |
| Mateusz Wrona | Sheffield | Monday to Friday | 25 | 0 | 21 | 0 | 3 | 0 | 1 |
| Thandi Mokoena | Sheffield | Monday to Friday | 25 | 0 | 20 | 0 | 3 | 0 | 2 |
| Declan Furey | Sheffield | Monday to Friday | 25 | 0 | 20 | 0 | 4 | 0 | 1 |
| Aisling Moran | Sheffield | Monday to Friday | 25 | 0 | 18 | 2 | 0 | 0 | 5 |
| Gethin Bevan | Sheffield | Monday to Friday | 25 | 0 | 16 | 0 | 0 | 0 | 9 |
| Hamid Sadeghi | Sheffield | Monday to Friday | 25 | 0 | 20 | 0 | 2 | 0 | 3 |
| Greta Köhler | Hamburg | Monday to Friday | 28 | 0 | 27 | 0 | 0 | 0 | 1 |
| Lotte Behrens | Hamburg | Monday to Friday | 28 | 0 | 20 | 3 | 0 | 0 | 5 |
| Tobias Harms | Hamburg | Monday to Friday | 28 | 0 | 24.5 | 0 | 1.5 | 0 | 2 |
| Sibel Aydin | Hamburg | Monday to Friday | 9.67 | 0 | 5 | 0 | 0 | 0 | 4.67 |
| Luca Ferrante | Hamburg | Monday, Tuesday, Wednesday | 22.4 | 0 | 20 | 0 | 0 | 0 | 2.4 |
| Ines Falk | Hamburg | Monday, Tuesday, Wednesday | 16.8 | 0 | 12 | 3 | 0 | 0 | 1.8 |
| Chloe Ashworth | Sheffield | Monday to Friday | 25 | 0 | 21 | 0 | 2 | 0 | 2 |
| Piotr Zielak | Sheffield | Monday to Friday | 25 | 0 | 25 | 0 | 0 | 0 | 0 |
| Meera Kurup | Remote (England) | Monday to Friday | 25 | 0 | 21 | 0 | 0 | 0 | 4 |
| Beatriz Couto | Sheffield | Monday to Friday | 25 | 0 | 25 | 0 | 0 | 0 | 0 |
| Callum Priestley | Sheffield | Monday to Friday | 25 | 2 | 21 | 2 | 0 | 0 | 4 |
| Joanna Thackray | Sheffield | Monday to Friday | 25 | 0 | 20 | 0 | 2 | 0 | 3 |
| Adaeze Nwosu | Sheffield | Tuesday, Wednesday, Thursday | 19.8 | 0 | 18 | 0 | 0 | 0 | 1.8 |
| Imran Baig | Sheffield | Monday to Friday | 25 | 0 | 16 | 5 | 0 | 0 | 4 |
| Hana Kolarova | Sheffield | Monday to Friday | 25 | 0 | 16 | 0 | 0 | 0 | 9 |
| Mihai Cernat | Sheffield | Monday, Thursday, Friday | 19.8 | 0 | 15 | 2 | 1 | 0 | 1.8 |

## Public holidays used

| Place | 2026 | 2027 |
|---|---|---|
| Sheffield | Thu 1 Jan, Fri 3 Apr, Mon 6 Apr, Mon 4 May, Mon 25 May, Mon 31 Aug, Fri 25 Dec, Mon 28 Dec | Fri 1 Jan, Fri 26 Mar, Mon 29 Mar, Mon 3 May, Mon 31 May, Mon 30 Aug, Mon 27 Dec, Tue 28 Dec |
| Hamburg | Thu 1 Jan, Fri 3 Apr, Mon 6 Apr, Fri 1 May, Thu 14 May, Mon 25 May, Sat 3 Oct, Sat 31 Oct, Fri 25 Dec, Sat 26 Dec | Fri 1 Jan, Fri 26 Mar, Mon 29 Mar, Sat 1 May, Thu 6 May, Mon 17 May, Sun 3 Oct, Sun 31 Oct, Sat 25 Dec, Sun 26 Dec |

Remote staff use England's days. Hamburg's Reformationstag (31 October) is typed in as a company day; it is a Saturday in 2026 and a Sunday in 2027.

## Notes for the planner

1. **U24's "Book 21–24 Dec" cannot work for Maya.** That is 4 working days in Hamburg against Maya's 3 left. The sample's demo booking is **Tue 22 to Thu 24 Dec** (3 days, leaves 0).
2. **U24 gives Jonas "Christmas: 10 ask, 2 places", but the limit is the Workshop's.** Under Q8 Jonas reaches only direct reports, so the ten are decided by Henrik. The sample follows the reach rule. The demo needs Henrik as a viewer for that one shortcut, or a Design example.
3. **§4.2 routes sickness past a cover "to the manager's manager or HR", but §7, Q8 and D12 give a manager's manager no read of it.** With Elif away, Elif's manager is also the cover. Failing safe, the sample tells HR and Henrik sees only "Away".
4. **D5 "an end date is never empty" against "no end date yet".** Felix's row ends today, carries `open: true`, and is extended a day at a time (F6). Screens say "no end date yet".
5. **`awayFor` carries no return date for anyone.** Giving one only on annual leave would mark every row without one as sick or parental, which is the leak D5 exists to stop. If the design wants "back Monday", it must be offered for all or none.
6. **A notice for 31 December is already too late at the clock** (90 days before is 2 October). So Maya's days cannot lapse on 31 December 2026. The Germany preset carries nothing to 31 March by itself, so after the close her days are held and lapse only 90 days after a fresh notice (S42).
7. **Maya's 3 days are extra-tier,** because statutory days are used first. The plan does not say whether contractual extra days may lapse without notice, so the sample applies the D10 gate to both tiers.
8. **Hamburg's Reformation Day changes no count in 2026 or 2027**: it falls on a Saturday, then a Sunday. It is typed in as asked, but no screen can show its effect until 2028.
9. **The late joiner's carry** (Sibel, to 31 December 2027) follows the critic's reading of §7(3) BUrlG, which F7 itself marks "check this". The close preview shows Sibel (and Lotte, whose reason is urgent) lapsing until HR records the reason in the close run, which then carries them (S42).
10. **Requests for Christmas close on Fri 20 Nov** in the sample. U8's example date of 1 November would be before several of the ten asked. Until then the 2-working-day wait does not move them up the chain.
11. **§6 lists balances as own, manager and HR, but Q8 gives a manager "direct reports, plus those they cover for".** A cover cannot decide without the balance, so the sample lets a cover read balances and requests, and never a discreet type.
12. **"Team and location" (Q16) is read as either**: a colleague sees people in their department or at their location. Reading it as both would hide Felix (remote) from Maya.
13. **The comp's Noa task "Create accounts: mail, wiki, floor app" contradicted Noa having no mailbox.** It now reads "Create the sign-in, print the slip, add to wiki and floor app".
14. **The leaver's "earned" uses (25 + 8) × days/365, with public holidays counted as taken.** The plan does not fix the England formula, and this is the one that keeps the statutory floor.
