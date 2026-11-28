/*
 * VENDORED from the engine's catalogue (packages/i18n/locales/<tag>/email.json,
 * `leaveLimits`). Never hand-edit this copy: change the engine and re-run
 * `node scripts/sync-limit-words.mjs`.
 *
 * What each country's preset does not model (S50 b, D19), one plain sentence
 * each, in the desk's eight languages, in the order the preset states them.
 */
import type { LocaleTag } from "../../i18n/locales.ts";

export type LimitPreset = "england-wales" | "germany" | "us";

export const LIMIT_WORDS: Readonly<Record<LimitPreset, Readonly<Record<LocaleTag, readonly string[]>>>> = {
  "england-wales": {
    "en-US": [
      "Not for irregular-hours or part-year workers: their holiday builds up at 12.07% of the hours they work, which this preset does not count.",
      "Gives a joiner their days for the year at once, pro rata. The rule that a worker in their first year builds up a twelfth a month is left to the policy.",
      "Runs the leave year from January to December. A leave year that starts on another day (often 1 April) is not modelled.",
      "Carries up to 5 days to 31 March by itself. Days a person could not take because of sickness or family leave carry only when HR records a reason.",
      "Records sickness but works out no statutory sick pay.",
      "Time off in lieu has no rule in law: any TOIL is the policy's own.",
      "Works out no holiday pay: not the 52-week average for pay that varies, nor what is paid for untaken days on leaving. The leaver's statement gives the days."
    ],
    "de-DE": [
      "Nicht für Beschäftigte mit unregelmäßigen Arbeitszeiten oder nur einem Teil des Jahres: Ihr Urlaub entsteht mit 12,07 % der gearbeiteten Stunden, was diese Vorlage nicht zählt.",
      "Gibt neuen Beschäftigten ihre Tage für das Jahr sofort, anteilig. Die Regel, dass im ersten Jahr jeden Monat ein Zwölftel entsteht, bleibt der Richtlinie überlassen.",
      "Das Urlaubsjahr läuft von Januar bis Dezember. Ein Urlaubsjahr, das an einem anderen Tag beginnt (oft am 1. April), ist nicht abgebildet.",
      "Überträgt von selbst bis zu 5 Tage bis zum 31. März. Tage, die wegen Krankheit oder Elternzeit nicht genommen werden konnten, werden nur übertragen, wenn HR einen Grund erfasst.",
      "Erfasst Krankheit, berechnet aber kein gesetzliches Krankengeld (Statutory Sick Pay).",
      "Für Freizeitausgleich gibt es keine gesetzliche Regel: Jeder Freizeitausgleich (TOIL) folgt allein der Richtlinie.",
      "Berechnet kein Urlaubsentgelt: weder den 52-Wochen-Durchschnitt bei schwankendem Lohn noch die Zahlung für nicht genommene Tage beim Ausscheiden. Die Abrechnung beim Ausscheiden nennt die Tage."
    ],
    "fr-FR": [
      "Ne convient pas aux salariés à horaires irréguliers ou à l’année partielle : leurs congés s’acquièrent à 12,07 % des heures travaillées, ce que ce modèle ne compte pas.",
      "Donne d’emblée à un nouvel arrivant ses jours de l’année, au prorata. La règle selon laquelle un salarié acquiert un douzième par mois pendant sa première année est laissée à la politique.",
      "L’année de congés va de janvier à décembre. Une année de congés qui commence un autre jour (souvent le 1er avril) n’est pas prise en charge.",
      "Reporte de lui-même jusqu’à 5 jours jusqu’au 31 mars. Les jours qu’une personne n’a pas pu prendre pour maladie ou congé familial ne sont reportés que si les RH enregistrent un motif.",
      "Enregistre les arrêts maladie mais ne calcule pas l’indemnité légale de maladie (Statutory Sick Pay).",
      "Le repos compensateur n’a pas de règle légale : tout repos compensateur (TOIL) relève de la seule politique.",
      "Ne calcule aucune indemnité de congés : ni la moyenne sur 52 semaines pour une rémunération variable, ni le paiement des jours non pris au départ. Le relevé de départ donne les jours."
    ],
    "cs-CZ": [
      "Není pro zaměstnance s nepravidelnou pracovní dobou nebo jen na část roku: jejich dovolená vzniká ve výši 12,07 % odpracovaných hodin, což tato předvolba nepočítá.",
      "Dává nově nastupujícímu jeho dny za rok hned, poměrně. Pravidlo, že v prvním roce vzniká každý měsíc jedna dvanáctina, je ponecháno na pravidlech firmy.",
      "Rok dovolené běží od ledna do prosince. Rok dovolené, který začíná jiným dnem (často 1. dubna), není podporován.",
      "Sama převádí až 5 dní do 31. března. Dny, které člověk nemohl vyčerpat kvůli nemoci nebo rodičovské dovolené, se převádějí, jen když HR zaznamená důvod.",
      "Zaznamenává nemoc, ale nepočítá zákonnou nemocenskou (Statutory Sick Pay).",
      "Náhradní volno za přesčas nemá zákonné pravidlo: každé náhradní volno (TOIL) se řídí jen pravidly firmy.",
      "Nepočítá náhradu mzdy za dovolenou: ani průměr za 52 týdnů u proměnlivé mzdy, ani proplacení nevyčerpaných dní při odchodu. Vyúčtování při odchodu uvádí dny."
    ],
    "da-DK": [
      "Ikke til ansatte med uregelmæssig arbejdstid eller kun en del af året: deres ferie optjenes med 12,07 % af de arbejdede timer, hvilket denne skabelon ikke tæller.",
      "Giver en nyansat årets dage med det samme, forholdsmæssigt. Reglen om, at man i det første år optjener en tolvtedel om måneden, er overladt til politikken.",
      "Ferieåret løber fra januar til december. Et ferieår, der begynder en anden dag (ofte 1. april), understøttes ikke.",
      "Overfører selv op til 5 dage til 31. marts. Dage, som en person ikke kunne holde på grund af sygdom eller orlov, overføres kun, når HR registrerer en grund.",
      "Registrerer sygdom, men beregner ingen lovpligtig sygedagpenge (Statutory Sick Pay).",
      "Afspadsering har ingen regel i loven: al afspadsering (TOIL) følger alene politikken.",
      "Beregner ingen feriebetaling: hverken gennemsnittet over 52 uger ved svingende løn eller betalingen for ikke-holdte dage ved fratræden. Opgørelsen ved fratræden viser dagene."
    ],
    "zh-CN": [
      "不适用于工时不固定或只工作一年中部分时间的员工：他们的假期按工作小时数的 12.07% 累积，本预设不计算这一点。",
      "新员工入职即按比例获得当年的全部天数。员工第一年每月累积十二分之一的规则交由政策决定。",
      "假期年度从一月到十二月。从其他日期开始的假期年度（通常为 4 月 1 日）不在支持范围内。",
      "自动结转最多 5 天至 3 月 31 日。因病假或家庭假未能休的天数，只有在 HR 记录原因后才会结转。",
      "记录病假，但不计算法定病假工资（Statutory Sick Pay）。",
      "调休在法律上没有规定：任何调休（TOIL）都只按政策执行。",
      "不计算假期工资：既不计算浮动工资的 52 周平均值，也不计算离职时未休天数的折算金额。离职结算单列出天数。"
    ],
    "zh-TW": [
      "不適用於工時不固定或只工作一年中部分時間的員工：他們的假期按工作時數的 12.07% 累積，本預設不計算這一點。",
      "新進員工到職即按比例取得當年的全部天數。員工第一年每月累積十二分之一的規則交由政策決定。",
      "假期年度從一月到十二月。從其他日期開始的假期年度（通常為 4 月 1 日）不在支援範圍內。",
      "自動結轉最多 5 天至 3 月 31 日。因病假或家庭假未能休的天數，只有在 HR 記錄原因後才會結轉。",
      "記錄病假，但不計算法定病假工資（Statutory Sick Pay）。",
      "補休在法律上沒有規定：任何補休（TOIL）都只依政策執行。",
      "不計算假期工資：既不計算浮動工資的 52 週平均值，也不計算離職時未休天數的折算金額。離職結算單列出天數。"
    ],
    "ar-EG": [
      "لا يناسب العاملين بساعات غير منتظمة أو لجزء من السنة فقط: تتراكم إجازاتهم بنسبة 12.07% من الساعات التي يعملونها، وهذا لا يحسبه هذا الإعداد المسبق.",
      "يمنح الموظف الجديد أيام السنة كلها فورًا، بالتناسب. أما قاعدة أن يتراكم للعامل في سنته الأولى جزء من اثني عشر كل شهر فمتروكة للسياسة.",
      "تمتد سنة الإجازات من يناير إلى ديسمبر. سنة الإجازات التي تبدأ في يوم آخر (غالبًا 1 أبريل) غير مدعومة.",
      "يرحّل تلقائيًا حتى 5 أيام إلى 31 مارس. أما الأيام التي لم يتمكن الشخص من أخذها بسبب المرض أو إجازة عائلية فلا تُرحَّل إلا إذا سجّل قسم الموارد البشرية سببًا.",
      "يسجّل المرض لكنه لا يحسب أجر المرض القانوني (Statutory Sick Pay).",
      "لا توجد قاعدة قانونية للإجازة التعويضية: أي إجازة تعويضية (TOIL) تخضع للسياسة وحدها.",
      "لا يحسب أجر الإجازة: لا متوسط 52 أسبوعًا للأجر المتغير، ولا ما يُدفع عن الأيام غير المأخوذة عند ترك العمل. يذكر كشف المغادرة الأيام."
    ]
  },
  "germany": {
    "en-US": [
      "Counts in five-day weeks: 20 statutory days. Somebody who works six days a week is owed 24 by law, which this preset does not work out.",
      "Does not hold back a joiner's days for the six-month waiting period (Wartezeit): they can be taken from the first day.",
      "Adds no days that other laws or agreements give: 5 more for a severely disabled person (SGB IX section 208), more for young people (JArbSchG), or a collective agreement's (Tarifvertrag). Set them in the policy.",
      "Treats the extra days like the statutory ones: they lapse only after a notice and are held through sickness. A contract may set other terms for them.",
      "Carries nothing by itself. Days carried to 31 March for urgent business or personal reasons (BUrlG section 7) need a reason HR records.",
      "Takes each place's public holidays, which differ by state, from the holiday add-on: it keeps no calendar of its own.",
      "Works out no holiday pay (the 13-week average), no holiday bonus (Urlaubsgeld), and no payment for untaken days on leaving (Urlaubsabgeltung). The leaver's statement gives the days."
    ],
    "de-DE": [
      "Zählt in Fünftagewochen: 20 gesetzliche Tage. Wer sechs Tage die Woche arbeitet, hat gesetzlich Anspruch auf 24, was diese Vorlage nicht berechnet.",
      "Hält die Tage neuer Beschäftigter nicht für die sechsmonatige Wartezeit zurück: Sie können ab dem ersten Tag genommen werden.",
      "Fügt keine Tage hinzu, die andere Gesetze oder Vereinbarungen geben: 5 weitere für schwerbehinderte Menschen (§ 208 SGB IX), mehr für Jugendliche (JArbSchG) oder die eines Tarifvertrags. Legen Sie sie in der Richtlinie fest.",
      "Behandelt die zusätzlichen Tage wie die gesetzlichen: Sie verfallen nur nach einem Hinweis und bleiben bei Krankheit erhalten. Ein Vertrag kann für sie anderes regeln.",
      "Überträgt nichts von selbst. Tage, die aus dringenden betrieblichen oder persönlichen Gründen bis zum 31. März übertragen werden (§ 7 BUrlG), brauchen einen Grund, den HR erfasst.",
      "Übernimmt die Feiertage jedes Standorts, die je Bundesland verschieden sind, aus dem Feiertags-Add-on: Einen eigenen Kalender führt sie nicht.",
      "Berechnet kein Urlaubsentgelt (den 13-Wochen-Durchschnitt), kein Urlaubsgeld und keine Urlaubsabgeltung beim Ausscheiden. Die Abrechnung beim Ausscheiden nennt die Tage."
    ],
    "fr-FR": [
      "Compte en semaines de cinq jours : 20 jours légaux. Une personne qui travaille six jours par semaine a droit à 24 selon la loi, ce que ce modèle ne calcule pas.",
      "Ne retient pas les jours d’un nouvel arrivant pendant la période d’attente de six mois (Wartezeit) : ils peuvent être pris dès le premier jour.",
      "N’ajoute pas les jours que d’autres lois ou accords accordent : 5 de plus pour une personne lourdement handicapée (SGB IX, article 208), davantage pour les jeunes (JArbSchG), ou ceux d’une convention collective (Tarifvertrag). Fixez-les dans la politique.",
      "Traite les jours supplémentaires comme les jours légaux : ils ne sont perdus qu’après un avis et sont conservés pendant une maladie. Un contrat peut en décider autrement.",
      "Ne reporte rien de lui-même. Les jours reportés jusqu’au 31 mars pour des raisons urgentes de service ou personnelles (BUrlG, article 7) demandent un motif enregistré par les RH.",
      "Reprend les jours fériés de chaque site, qui varient selon le Land, depuis le module des jours fériés : il ne tient pas de calendrier propre.",
      "Ne calcule ni l’indemnité de congés (la moyenne sur 13 semaines), ni la prime de vacances (Urlaubsgeld), ni le paiement des jours non pris au départ (Urlaubsabgeltung). Le relevé de départ donne les jours."
    ],
    "cs-CZ": [
      "Počítá v pětidenních týdnech: 20 zákonných dní. Kdo pracuje šest dní v týdnu, má ze zákona nárok na 24, což tato předvolba nepočítá.",
      "Nezadržuje dny nově nastupujícího po šestiměsíční čekací dobu (Wartezeit): lze je čerpat od prvního dne.",
      "Nepřidává dny, které dávají jiné zákony nebo dohody: 5 navíc pro osobu s těžkým zdravotním postižením (SGB IX, § 208), více pro mladistvé (JArbSchG) nebo dny kolektivní smlouvy (Tarifvertrag). Nastavte je v pravidlech.",
      "Zachází s dny navíc jako se zákonnými: propadají jen po upozornění a během nemoci se drží. Smlouva pro ně může stanovit jiné podmínky.",
      "Sama nic nepřevádí. Dny převedené do 31. března z naléhavých provozních nebo osobních důvodů (BUrlG, § 7) potřebují důvod, který zaznamená HR.",
      "Svátky každého místa, které se liší podle spolkové země, přebírá z doplňku svátků: vlastní kalendář nevede.",
      "Nepočítá náhradu mzdy za dovolenou (průměr za 13 týdnů), příspěvek na dovolenou (Urlaubsgeld) ani proplacení nevyčerpaných dní při odchodu (Urlaubsabgeltung). Vyúčtování při odchodu uvádí dny."
    ],
    "da-DK": [
      "Tæller i femdagesuger: 20 lovpligtige dage. Den, der arbejder seks dage om ugen, har ifølge loven ret til 24, hvilket denne skabelon ikke beregner.",
      "Holder ikke en nyansats dage tilbage i den seks måneder lange ventetid (Wartezeit): de kan holdes fra første dag.",
      "Lægger ikke dage til, som andre love eller aftaler giver: 5 mere for en svært handicappet person (SGB IX § 208), flere for unge (JArbSchG) eller en overenskomsts (Tarifvertrag). Angiv dem i politikken.",
      "Behandler de ekstra dage som de lovpligtige: de bortfalder kun efter et varsel og holdes tilbage under sygdom. En kontrakt kan fastsætte andre vilkår for dem.",
      "Overfører intet af sig selv. Dage, der overføres til 31. marts af tvingende driftsmæssige eller personlige grunde (BUrlG § 7), kræver en grund, som HR registrerer.",
      "Henter hvert steds helligdage, der varierer fra delstat til delstat, fra helligdagstilføjelsen: den fører ingen kalender selv.",
      "Beregner hverken feriebetaling (gennemsnittet over 13 uger), feriepenge (Urlaubsgeld) eller betaling for ikke-holdte dage ved fratræden (Urlaubsabgeltung). Opgørelsen ved fratræden viser dagene."
    ],
    "zh-CN": [
      "按每周五天计算：法定 20 天。每周工作六天的人依法享有 24 天，本预设不计算这一点。",
      "不会因六个月等待期（Wartezeit）而暂扣新员工的天数：从第一天起即可休假。",
      "不添加其他法律或协议给予的天数：重度残疾人额外 5 天（SGB IX 第 208 条）、未成年人更多天数（JArbSchG），或集体协议（Tarifvertrag）的天数。请在政策中设置。",
      "额外天数与法定天数同等对待：只有在发出通知后才会作废，病假期间予以保留。合同可以对其另作约定。",
      "不会自动结转。因紧急的业务或个人原因结转至 3 月 31 日的天数（BUrlG 第 7 条）需要 HR 记录原因。",
      "各地点的公共假日因联邦州而异，取自节假日插件：本预设没有自己的日历。",
      "不计算假期工资（13 周平均值）、假期津贴（Urlaubsgeld），也不计算离职时未休天数的折算金额（Urlaubsabgeltung）。离职结算单列出天数。"
    ],
    "zh-TW": [
      "按每週五天計算：法定 20 天。每週工作六天的人依法享有 24 天，本預設不計算這一點。",
      "不會因六個月等待期（Wartezeit）而暫扣新進員工的天數：從第一天起即可休假。",
      "不加入其他法律或協議給予的天數：重度身心障礙者額外 5 天（SGB IX 第 208 條）、未成年人更多天數（JArbSchG），或團體協約（Tarifvertrag）的天數。請在政策中設定。",
      "額外天數與法定天數同等對待：只有在發出通知後才會失效，病假期間予以保留。合約可以對其另作約定。",
      "不會自動結轉。因緊急的業務或個人原因結轉至 3 月 31 日的天數（BUrlG 第 7 條）需要 HR 記錄原因。",
      "各地點的國定假日因邦而異，取自節假日外掛：本預設沒有自己的日曆。",
      "不計算假期工資（13 週平均值）、假期津貼（Urlaubsgeld），也不計算離職時未休天數的折算金額（Urlaubsabgeltung）。離職結算單列出天數。"
    ],
    "ar-EG": [
      "يحسب بأسابيع من خمسة أيام: 20 يومًا قانونيًا. من يعمل ستة أيام في الأسبوع يستحق قانونًا 24 يومًا، وهذا لا يحسبه هذا الإعداد المسبق.",
      "لا يحجز أيام الموظف الجديد خلال فترة الانتظار البالغة ستة أشهر (Wartezeit): يمكن أخذها من اليوم الأول.",
      "لا يضيف أيامًا تمنحها قوانين أو اتفاقيات أخرى: 5 أيام إضافية لذوي الإعاقة الشديدة (المادة 208 من SGB IX)، وأكثر للأحداث (JArbSchG)، أو أيام اتفاقية العمل الجماعية (Tarifvertrag). حدّدها في السياسة.",
      "يعامل الأيام الإضافية كالأيام القانونية: لا تسقط إلا بعد إشعار وتُحفظ أثناء المرض. يجوز للعقد أن يحدد لها شروطًا أخرى.",
      "لا يرحّل شيئًا تلقائيًا. الأيام المرحّلة إلى 31 مارس لأسباب عمل أو أسباب شخصية ملحّة (المادة 7 من BUrlG) تحتاج إلى سبب يسجّله قسم الموارد البشرية.",
      "يأخذ العطلات الرسمية لكل موقع، وهي تختلف من ولاية إلى أخرى، من إضافة العطلات: ولا يحتفظ بتقويم خاص به.",
      "لا يحسب أجر الإجازة (متوسط 13 أسبوعًا)، ولا علاوة الإجازة (Urlaubsgeld)، ولا ما يُدفع عن الأيام غير المأخوذة عند ترك العمل (Urlaubsabgeltung). يذكر كشف المغادرة الأيام."
    ]
  },
  "us": {
    "en-US": [
      "No federal minimum exists: the days a year are the policy's own, 15 until HR confirms a figure.",
      "Records sick leave but not the paid sick leave laws of each state or city: how much is earned, capped and carried over.",
      "Has no cap on what builds up and lets nothing expire. A policy with a cap, or with days that lapse at the year's end (some states forbid it), is not modelled.",
      "Works out no payment for unused days when somebody leaves, which some states require. The leaver's statement gives the days.",
      "Earns days month by month, not by the hours worked.",
      "Does not count the 12 weeks of unpaid, protected leave under FMLA, or state family leave."
    ],
    "de-DE": [
      "Ein bundesweites Minimum gibt es nicht: Die Tage im Jahr legt die Richtlinie fest, 15, bis HR eine Zahl bestätigt.",
      "Erfasst Krankheitstage, aber nicht die Gesetze der Bundesstaaten oder Städte zur bezahlten Krankheitszeit: wie viel entsteht, begrenzt und übertragen wird.",
      "Begrenzt nicht, was sich ansammelt, und lässt nichts verfallen. Eine Richtlinie mit Obergrenze oder mit Tagen, die zum Jahresende verfallen (manche Bundesstaaten verbieten das), ist nicht abgebildet.",
      "Berechnet keine Zahlung für nicht genommene Tage beim Ausscheiden, die manche Bundesstaaten vorschreiben. Die Abrechnung beim Ausscheiden nennt die Tage.",
      "Erwirbt Tage Monat für Monat, nicht nach gearbeiteten Stunden.",
      "Zählt weder die 12 Wochen unbezahlten, geschützten Urlaubs nach dem FMLA noch Familienurlaub der Bundesstaaten."
    ],
    "fr-FR": [
      "Il n’existe pas de minimum fédéral : les jours par an sont ceux de la politique, 15 tant que les RH n’ont pas confirmé un chiffre.",
      "Enregistre les congés maladie, mais pas les lois des États ou des villes sur les congés maladie payés : ce qui s’acquiert, est plafonné et est reporté.",
      "Ne plafonne pas ce qui s’accumule et ne laisse rien expirer. Une politique avec un plafond, ou avec des jours perdus en fin d’année (certains États l’interdisent), n’est pas prise en charge.",
      "Ne calcule pas le paiement des jours non pris au départ, que certains États imposent. Le relevé de départ donne les jours.",
      "Acquiert les jours mois par mois, pas selon les heures travaillées.",
      "Ne compte ni les 12 semaines de congé non payé et protégé prévues par le FMLA, ni les congés familiaux des États."
    ],
    "cs-CZ": [
      "Federální minimum neexistuje: dny za rok určují pravidla firmy, 15, dokud HR nepotvrdí číslo.",
      "Zaznamenává nemocenské volno, ale ne zákony jednotlivých států nebo měst o placeném nemocenském volnu: kolik vzniká, jaký je strop a co se převádí.",
      "Neomezuje, co se nastřádá, a nic nenechává propadnout. Pravidla se stropem nebo s dny, které na konci roku propadají (některé státy to zakazují), nejsou podporována.",
      "Nepočítá proplacení nevyčerpaných dní při odchodu, které některé státy vyžadují. Vyúčtování při odchodu uvádí dny.",
      "Dny vznikají měsíc po měsíci, ne podle odpracovaných hodin.",
      "Nepočítá 12 týdnů neplaceného chráněného volna podle FMLA ani rodinné volno jednotlivých států."
    ],
    "da-DK": [
      "Der findes intet føderalt minimum: dagene om året er politikkens egne, 15, indtil HR bekræfter et tal.",
      "Registrerer sygefravær, men ikke de enkelte staters eller byers love om betalt sygefravær: hvor meget der optjenes, loftet, og hvad der overføres.",
      "Har intet loft over det, der opspares, og lader intet udløbe. En politik med et loft eller med dage, der bortfalder ved årets udgang (nogle stater forbyder det), understøttes ikke.",
      "Beregner ingen betaling for ikke-holdte dage ved fratræden, som nogle stater kræver. Opgørelsen ved fratræden viser dagene.",
      "Optjener dage måned for måned, ikke efter arbejdede timer.",
      "Tæller ikke de 12 ugers ulønnede, beskyttede orlov efter FMLA eller staternes familieorlov."
    ],
    "zh-CN": [
      "联邦层面没有最低标准：每年的天数由政策自定，在 HR 确认数字前为 15 天。",
      "记录病假，但不涉及各州或城市的带薪病假法律：累积多少、上限多少、结转多少。",
      "对累积的天数不设上限，也不会让任何天数过期。设有上限或年底作废天数的政策（部分州禁止这样做）不在支持范围内。",
      "不计算离职时未休天数的折算金额，而部分州要求支付。离职结算单列出天数。",
      "按月累积天数，而不是按工作小时数。",
      "不计算 FMLA 规定的 12 周无薪受保护假期，也不计算各州的家庭假。"
    ],
    "zh-TW": [
      "聯邦層級沒有最低標準：每年的天數由政策自訂，在 HR 確認數字前為 15 天。",
      "記錄病假，但不涉及各州或城市的有薪病假法律：累積多少、上限多少、結轉多少。",
      "對累積的天數不設上限，也不會讓任何天數過期。設有上限或年底失效天數的政策（部分州禁止這樣做）不在支援範圍內。",
      "不計算離職時未休天數的折算金額，而部分州要求支付。離職結算單列出天數。",
      "按月累積天數，而不是按工作時數。",
      "不計算 FMLA 規定的 12 週無薪受保護假期，也不計算各州的家庭假。"
    ],
    "ar-EG": [
      "لا يوجد حد أدنى اتحادي: أيام السنة هي ما تحدده السياسة، 15 يومًا إلى أن يؤكد قسم الموارد البشرية رقمًا.",
      "يسجّل الإجازات المرضية لكن ليس قوانين الإجازة المرضية مدفوعة الأجر في كل ولاية أو مدينة: كم يتراكم، وما الحد الأقصى، وما يُرحَّل.",
      "لا يضع حدًا أقصى لما يتراكم ولا يترك شيئًا ينتهي. السياسة التي فيها حد أقصى، أو أيام تسقط في نهاية السنة (تمنعها بعض الولايات)، غير مدعومة.",
      "لا يحسب ما يُدفع عن الأيام غير المأخوذة عند ترك العمل، وهو ما تشترطه بعض الولايات. يذكر كشف المغادرة الأيام.",
      "يكتسب الأيام شهرًا بشهر، لا بحسب ساعات العمل.",
      "لا يحسب أسابيع الإجازة غير المدفوعة المحمية الاثني عشر بموجب FMLA، ولا الإجازات العائلية في الولايات."
    ]
  }
};
