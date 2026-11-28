/**
 * The e-mails' words in the seven languages beside English (the English and
 * the shape are in `email-en.ts`, the layout in `emails.ts`). The short marks
 * ({P}, {FROM}, …) are the outbox's variables and stay as they are.
 *
 * EVERY LANGUAGE HERE IS AN UNREVIEWED DRAFT until a native speaker has read it.
 * Sentences that name a person are worded to need no grammatical gender, and
 * none names a leave type or says "sick" (BN-14).
 */
import type { Words } from "./email-en.ts";

export const EMAIL_DE: Words = {
  kinds: {
    "leave-asked": { name: "Abwesenheit zu entscheiden", subject: "{P} hat Abwesenheit beantragt", preheader: "{FROM} bis {TO}. Öffne den Antrag, um zu entscheiden.", heading: "{P} hat Abwesenheit beantragt", intro: "Hallo {N}, {P} hat Abwesenheit beantragt, und du kannst darüber entscheiden." },
    "leave-step": { name: "Abwesenheit, zweiter Schritt", subject: "Zweiter Schritt: Abwesenheit von {P}", preheader: "Der erste Schritt ist zugesagt. Der nächste liegt bei dir.", heading: "Zweiter Schritt: Abwesenheit von {P}", intro: "Hallo {N}, der erste Schritt für die Abwesenheit von {P} ist zugesagt, und über den zweiten entscheidest du." },
    "leave-change-asked": { name: "Änderung einer zugesagten Abwesenheit", subject: "{P} hat zu einer zugesagten Abwesenheit angefragt", preheader: "Bis du entscheidest, bleiben die zugesagten Tage gebucht.", heading: "{P} hat zu einer zugesagten Abwesenheit angefragt", intro: "Hallo {N}, {P} hat zu einer Abwesenheit angefragt, die schon zugesagt ist." },
    "leave-decided": { name: "Deine Abwesenheit hat eine Antwort", subject: "Dein Abwesenheitsantrag hat eine Antwort", preheader: "{FROM} bis {TO}. Öffne den Antrag, um sie zu sehen.", heading: "Dein Abwesenheitsantrag hat eine Antwort", intro: "Hallo {N}, über deinen Abwesenheitsantrag wurde entschieden." },
    "leave-cancelled": { name: "Abwesenheit vor der Entscheidung storniert", subject: "{P} hat einen Abwesenheitsantrag storniert", preheader: "Für dich ist nichts zu tun.", heading: "{P} hat einen Abwesenheitsantrag storniert", intro: "Hallo {N}, {P} hat die Abwesenheit storniert, über die du entscheiden solltest." },
    "leave-withdrawn": { name: "Zugesagte Abwesenheit zurückgezogen", subject: "Deine zugesagte Abwesenheit wurde zurückgezogen", preheader: "{FROM} bis {TO}. Die Tage sind wieder in deinem Kontingent.", heading: "Deine zugesagte Abwesenheit wurde zurückgezogen", intro: "Hallo {N}, eine dir zugesagte Abwesenheit wurde zurückgezogen. Die Tage sind wieder in deinem Kontingent." },
    "leave-sick-reported": { name: "Jemand ist nicht da", subject: "{P} ist nicht da", preheader: "Ab {FROM}. Plane den Tag ohne diese Person.", heading: "{P} ist nicht da", intro: "Hallo {N}, {P} hat {APP} mitgeteilt, ab {FROM} nicht da zu sein." },
    "leave-sick-ended": { name: "Jemand ist zurück", subject: "{P} ist zurück", preheader: "Der letzte Tag der Abwesenheit war {TO}.", heading: "{P} ist zurück", intro: "Hallo {N}, {P} ist zurück. Der letzte Tag der Abwesenheit war {TO}." },
    "leave-recorded": { name: "Abwesenheit erfasst", subject: "Für dich wurde eine Abwesenheit erfasst", preheader: "{FROM} bis {TO}.", heading: "Für dich wurde eine Abwesenheit erfasst", intro: "Hallo {N}, für dich wurde eine Abwesenheit erfasst, von {FROM} bis {TO}." },
    "leave-returned": { name: "Tage zurückgegeben", subject: "Tage deiner Abwesenheit sind wieder in deinem Kontingent", preheader: "Öffne deine Abwesenheiten, um zu sehen, welche.", heading: "Tage sind wieder in deinem Kontingent", intro: "Hallo {N}, einige Tage deiner Abwesenheit wurden dir zurückgegeben." },
    "leave-expiry": { name: "Deine übrigen Tage", subject: "Zu deinen übrigen Urlaubstagen", preheader: "Bitte bewahre diese E-Mail auf: Sie ist dein Nachweis dieses Hinweises.", heading: "Zu deinen übrigen Urlaubstagen", intro: "Hallo {N}, es gibt einen Hinweis zu deinen übrigen Tagen. Öffne deine Abwesenheiten, um ihn zu lesen." },
    "leave-adjusted": { name: "Deine Abwesenheit wurde neu berechnet", subject: "Deine Abwesenheit wurde aktualisiert", preheader: "Deine Arbeitstage oder Bedingungen haben sich geändert.", heading: "Deine Abwesenheit wurde aktualisiert", intro: "Hallo {N}, deine Arbeitstage oder Bedingungen haben sich geändert, deshalb wurde deine Abwesenheit neu berechnet." },
  },
  who: "Wer", firstDay: "Erster Tag", lastDay: "Letzter Tag", now: "Jetzt", askedFor: "Stattdessen angefragt",
  open: "Antrag öffnen", openMine: "Meine Abwesenheiten öffnen",
  linkOnly: "Der Link öffnet nur den Antrag. Entschieden wird erst, wenn du in {APP} wählst.",
  whyDecide: "Warum du das bekommst: Du entscheidest über diesen Antrag oder vertrittst jemanden, der es tut.",
  whyYours: "Warum du das bekommst: Es geht um deine eigene Abwesenheit.",
  changeLine: "{P} möchte die Tage auf {NFROM} bis {NTO} ändern.", cancelLine: "{P} möchte diese Abwesenheit aufgeben.",
  stays: "Bis du entscheidest, bleiben die zugesagten Tage gebucht.", nothingToDo: "Für dich ist nichts zu tun.",
  readWhy: "Öffne den Antrag, um zu sehen, wer entschieden hat und was geschrieben wurde.",
  noDetail: "Diese E-Mail nennt die Art der Abwesenheit absichtlich nicht.", footer: "{APP} · People Ops",
};

export const EMAIL_FR: Words = {
  kinds: {
    "leave-asked": { name: "Congé à décider", subject: "{P} a demandé un congé", preheader: "Du {FROM} au {TO}. Ouvrez la demande pour décider.", heading: "{P} a demandé un congé", intro: "Bonjour {N}, {P} a demandé un congé, et vous pouvez en décider." },
    "leave-step": { name: "Congé, deuxième étape", subject: "Deuxième étape : le congé de {P}", preheader: "La première étape est approuvée. La suivante vous revient.", heading: "Deuxième étape : le congé de {P}", intro: "Bonjour {N}, la première étape du congé de {P} est approuvée, et la deuxième vous revient." },
    "leave-change-asked": { name: "Modification d'un congé approuvé", subject: "{P} a fait une demande sur un congé approuvé", preheader: "Jusqu'à votre décision, les jours approuvés restent réservés.", heading: "{P} a fait une demande sur un congé approuvé", intro: "Bonjour {N}, {P} a fait une demande sur un congé déjà approuvé." },
    "leave-decided": { name: "Votre congé a une réponse", subject: "Votre demande de congé a une réponse", preheader: "Du {FROM} au {TO}. Ouvrez la demande pour la voir.", heading: "Votre demande de congé a une réponse", intro: "Bonjour {N}, une décision a été prise sur votre demande de congé." },
    "leave-cancelled": { name: "Congé annulé avant décision", subject: "{P} a annulé une demande de congé", preheader: "Vous n'avez rien à faire.", heading: "{P} a annulé une demande de congé", intro: "Bonjour {N}, {P} a annulé le congé sur lequel vous deviez décider." },
    "leave-withdrawn": { name: "Congé approuvé retiré", subject: "Votre congé approuvé a été retiré", preheader: "Du {FROM} au {TO}. Les jours sont revenus sur votre solde.", heading: "Votre congé approuvé a été retiré", intro: "Bonjour {N}, un congé qui vous avait été approuvé a été retiré. Les jours sont revenus sur votre solde." },
    "leave-sick-reported": { name: "Une absence", subject: "{P} ne sera pas là", preheader: "À partir du {FROM}. Prévoyez la journée sans cette personne.", heading: "{P} ne sera pas là", intro: "Bonjour {N}, {P} a indiqué à {APP} être absent·e à partir du {FROM}." },
    "leave-sick-ended": { name: "Un retour", subject: "{P} est de retour", preheader: "Le dernier jour d'absence était le {TO}.", heading: "{P} est de retour", intro: "Bonjour {N}, {P} est de retour. Le dernier jour d'absence était le {TO}." },
    "leave-recorded": { name: "Absence enregistrée", subject: "Une absence a été enregistrée pour vous", preheader: "Du {FROM} au {TO}.", heading: "Une absence a été enregistrée pour vous", intro: "Bonjour {N}, une absence a été enregistrée pour vous, du {FROM} au {TO}." },
    "leave-returned": { name: "Jours rendus", subject: "Des jours de congé sont revenus sur votre solde", preheader: "Ouvrez vos congés pour voir lesquels.", heading: "Des jours sont revenus sur votre solde", intro: "Bonjour {N}, certains jours de votre congé vous ont été rendus." },
    "leave-expiry": { name: "Vos jours restants", subject: "À propos de vos jours de congé restants", preheader: "Conservez cet e-mail : c'est votre trace de cet avis.", heading: "À propos de vos jours de congé restants", intro: "Bonjour {N}, un avis concerne vos jours restants. Ouvrez vos congés pour le lire." },
    "leave-adjusted": { name: "Vos congés ont été recalculés", subject: "Vos congés ont été mis à jour", preheader: "Vos jours de travail ou vos conditions ont changé.", heading: "Vos congés ont été mis à jour", intro: "Bonjour {N}, vos jours de travail ou vos conditions ont changé, vos congés ont donc été recalculés." },
  },
  who: "Qui", firstDay: "Premier jour", lastDay: "Dernier jour", now: "Maintenant", askedFor: "Demandé à la place",
  open: "Ouvrir la demande", openMine: "Ouvrir mes congés",
  linkOnly: "Le lien ouvre seulement la demande. Rien n'est décidé avant votre choix dans {APP}.",
  whyDecide: "Pourquoi vous recevez ceci : vous décidez de cette demande, ou vous remplacez la personne qui en décide.",
  whyYours: "Pourquoi vous recevez ceci : il s'agit de votre propre congé.",
  changeLine: "{P} a demandé à changer les jours pour du {NFROM} au {NTO}.", cancelLine: "{P} a demandé à renoncer à ce congé.",
  stays: "Jusqu'à votre décision, les jours approuvés restent réservés.", nothingToDo: "Vous n'avez rien à faire.",
  readWhy: "Ouvrez la demande pour voir qui a décidé et ce qui a été écrit.",
  noDetail: "Cet e-mail ne précise volontairement pas le type de congé.", footer: "{APP} · People Ops",
};

export const EMAIL_DA: Words = {
  kinds: {
    "leave-asked": { name: "Fravær at beslutte", subject: "{P} har anmodet om fri", preheader: "{FROM} til {TO}. Åbn anmodningen for at beslutte.", heading: "{P} har anmodet om fri", intro: "Hej {N}, {P} har anmodet om fri, og du kan beslutte det." },
    "leave-step": { name: "Fravær, andet trin", subject: "Andet trin: fri for {P}", preheader: "Første trin er godkendt. Det næste er dit.", heading: "Andet trin: fri for {P}", intro: "Hej {N}, første trin af fri for {P} er godkendt, og andet trin er dit at beslutte." },
    "leave-change-asked": { name: "Ændring af godkendt fri", subject: "{P} har spurgt om godkendt fri", preheader: "Indtil du beslutter, forbliver de godkendte dage booket.", heading: "{P} har spurgt om godkendt fri", intro: "Hej {N}, {P} har spurgt om fri, der allerede er godkendt." },
    "leave-decided": { name: "Din fri har et svar", subject: "Din anmodning om fri har et svar", preheader: "{FROM} til {TO}. Åbn anmodningen for at se det.", heading: "Din anmodning om fri har et svar", intro: "Hej {N}, der er truffet en beslutning om din anmodning om fri." },
    "leave-cancelled": { name: "Fri annulleret før en beslutning", subject: "{P} har annulleret en anmodning om fri", preheader: "Du skal ikke gøre noget.", heading: "{P} har annulleret en anmodning om fri", intro: "Hej {N}, {P} har annulleret den fri, du skulle beslutte." },
    "leave-withdrawn": { name: "Godkendt fri trukket tilbage", subject: "Din godkendte fri er trukket tilbage", preheader: "{FROM} til {TO}. Dagene er tilbage i din saldo.", heading: "Din godkendte fri er trukket tilbage", intro: "Hej {N}, fri, der var godkendt for dig, er trukket tilbage. Dagene er tilbage i din saldo." },
    "leave-sick-reported": { name: "Nogen er ikke på arbejde", subject: "{P} kommer ikke", preheader: "Fra {FROM}. Planlæg dagen uden vedkommende.", heading: "{P} kommer ikke", intro: "Hej {N}, {P} har meddelt {APP}, at vedkommende ikke kommer fra {FROM}." },
    "leave-sick-ended": { name: "Nogen er tilbage", subject: "{P} er tilbage", preheader: "Sidste fraværsdag var {TO}.", heading: "{P} er tilbage", intro: "Hej {N}, {P} er tilbage. Sidste fraværsdag var {TO}." },
    "leave-recorded": { name: "Fravær registreret", subject: "Der er registreret fravær for dig", preheader: "{FROM} til {TO}.", heading: "Der er registreret fravær for dig", intro: "Hej {N}, der er registreret fravær for dig fra {FROM} til {TO}." },
    "leave-returned": { name: "Dage givet tilbage", subject: "Dage af din fri er tilbage i din saldo", preheader: "Åbn din fri for at se hvilke.", heading: "Dage er tilbage i din saldo", intro: "Hej {N}, nogle dage af din fri er givet tilbage til dig." },
    "leave-expiry": { name: "Dine resterende dage", subject: "Om dine resterende feriedage", preheader: "Gem denne e-mail: den er din dokumentation for denne meddelelse.", heading: "Om dine resterende feriedage", intro: "Hej {N}, der er en meddelelse om dine resterende dage. Åbn din fri for at læse den." },
    "leave-adjusted": { name: "Din fri er beregnet igen", subject: "Din fri er opdateret", preheader: "Dine arbejdsdage eller vilkår er ændret.", heading: "Din fri er opdateret", intro: "Hej {N}, dine arbejdsdage eller vilkår er ændret, så din fri er beregnet igen." },
  },
  who: "Hvem", firstDay: "Første dag", lastDay: "Sidste dag", now: "Nu", askedFor: "Ønsket i stedet",
  open: "Åbn anmodningen", openMine: "Åbn min fri",
  linkOnly: "Linket åbner kun anmodningen. Intet besluttes, før du vælger i {APP}.",
  whyDecide: "Hvorfor du får dette: du beslutter denne anmodning eller dækker for den, der gør.",
  whyYours: "Hvorfor du får dette: det handler om din egen fri.",
  changeLine: "{P} har bedt om at ændre dagene til {NFROM} til {NTO}.", cancelLine: "{P} har bedt om at opgive denne fri.",
  stays: "Indtil du beslutter, forbliver de godkendte dage booket.", nothingToDo: "Du skal ikke gøre noget.",
  readWhy: "Åbn anmodningen for at se, hvem der besluttede, og hvad der blev skrevet.",
  noDetail: "Denne e-mail nævner bevidst ikke typen af fravær.", footer: "{APP} · People Ops",
};

export const EMAIL_CS: Words = {
  kinds: {
    "leave-asked": { name: "Volno k rozhodnutí", subject: "{P} žádá o volno", preheader: "{FROM} až {TO}. Otevřete žádost a rozhodněte.", heading: "{P} žádá o volno", intro: "Dobrý den, {N}, {P} žádá o volno a vy o něm můžete rozhodnout." },
    "leave-step": { name: "Volno, druhý krok", subject: "Druhý krok: volno, o které žádá {P}", preheader: "První krok je schválen. Další je na vás.", heading: "Druhý krok: volno, o které žádá {P}", intro: "Dobrý den, {N}, první krok volna, o které žádá {P}, je schválen a o druhém rozhodujete vy." },
    "leave-change-asked": { name: "Změna schváleného volna", subject: "{P} se ptá na schválené volno", preheader: "Dokud nerozhodnete, schválené dny zůstávají zarezervované.", heading: "{P} se ptá na schválené volno", intro: "Dobrý den, {N}, {P} se ptá na volno, které je už schválené." },
    "leave-decided": { name: "Vaše volno má odpověď", subject: "Vaše žádost o volno má odpověď", preheader: "{FROM} až {TO}. Otevřete žádost a podívejte se.", heading: "Vaše žádost o volno má odpověď", intro: "Dobrý den, {N}, o vaší žádosti o volno bylo rozhodnuto." },
    "leave-cancelled": { name: "Volno zrušené před rozhodnutím", subject: "{P} zrušil(a) žádost o volno", preheader: "Nemusíte nic dělat.", heading: "{P} zrušil(a) žádost o volno", intro: "Dobrý den, {N}, {P} zrušil(a) volno, o kterém jste měli rozhodnout." },
    "leave-withdrawn": { name: "Schválené volno odvoláno", subject: "Vaše schválené volno bylo odvoláno", preheader: "{FROM} až {TO}. Dny jsou zpět ve vašem zůstatku.", heading: "Vaše schválené volno bylo odvoláno", intro: "Dobrý den, {N}, volno, které vám bylo schváleno, bylo odvoláno. Dny jsou zpět ve vašem zůstatku." },
    "leave-sick-reported": { name: "Někdo nepřijde", subject: "{P} nepřijde", preheader: "Od {FROM}. Naplánujte den bez této osoby.", heading: "{P} nepřijde", intro: "Dobrý den, {N}, {P} dal(a) {APP} vědět, že od {FROM} nepřijde." },
    "leave-sick-ended": { name: "Někdo je zpět", subject: "{P} je zpět", preheader: "Poslední den nepřítomnosti byl {TO}.", heading: "{P} je zpět", intro: "Dobrý den, {N}, {P} je zpět. Poslední den nepřítomnosti byl {TO}." },
    "leave-recorded": { name: "Nepřítomnost zapsána", subject: "Byla vám zapsána nepřítomnost", preheader: "{FROM} až {TO}.", heading: "Byla vám zapsána nepřítomnost", intro: "Dobrý den, {N}, byla vám zapsána nepřítomnost od {FROM} do {TO}." },
    "leave-returned": { name: "Vrácené dny", subject: "Dny vašeho volna jsou zpět ve vašem zůstatku", preheader: "Otevřete své volno a podívejte se, které.", heading: "Dny jsou zpět ve vašem zůstatku", intro: "Dobrý den, {N}, některé dny vašeho volna vám byly vráceny." },
    "leave-expiry": { name: "Vaše zbývající dny", subject: "O vašich zbývajících dnech dovolené", preheader: "Tento e-mail si prosím uschovejte: je to váš záznam o tomto upozornění.", heading: "O vašich zbývajících dnech dovolené", intro: "Dobrý den, {N}, máte upozornění ke zbývajícím dnům. Otevřete své volno a přečtěte si ho." },
    "leave-adjusted": { name: "Vaše volno bylo přepočítáno", subject: "Vaše volno bylo aktualizováno", preheader: "Změnily se vaše pracovní dny nebo podmínky.", heading: "Vaše volno bylo aktualizováno", intro: "Dobrý den, {N}, změnily se vaše pracovní dny nebo podmínky, proto bylo vaše volno přepočítáno." },
  },
  who: "Kdo", firstDay: "První den", lastDay: "Poslední den", now: "Nyní", askedFor: "Požadováno místo toho",
  open: "Otevřít žádost", openMine: "Otevřít moje volno",
  linkOnly: "Odkaz žádost jen otevře. Nic se nerozhodne, dokud nevyberete v {APP}.",
  whyDecide: "Proč vám to přišlo: o této žádosti rozhodujete, nebo zastupujete toho, kdo rozhoduje.",
  whyYours: "Proč vám to přišlo: jde o vaše vlastní volno.",
  changeLine: "{P} žádá o změnu dnů na {NFROM} až {NTO}.", cancelLine: "{P} žádá o zrušení tohoto volna.",
  stays: "Dokud nerozhodnete, schválené dny zůstávají zarezervované.", nothingToDo: "Nemusíte nic dělat.",
  readWhy: "Otevřete žádost a uvidíte, kdo rozhodl a co napsal.",
  noDetail: "Tento e-mail záměrně neuvádí druh volna.", footer: "{APP} · People Ops",
};

export const EMAIL_AR: Words = {
  kinds: {
    "leave-asked": { name: "إجازة بانتظار القرار", subject: "طلب {P} إجازة", preheader: "من {FROM} إلى {TO}. افتح الطلب لتقرر.", heading: "طلب {P} إجازة", intro: "مرحبًا {N}، طلب {P} إجازة، ويمكنك أن تقرر بشأنها." },
    "leave-step": { name: "إجازة، الخطوة الثانية", subject: "الخطوة الثانية: إجازة {P}", preheader: "تمت الموافقة على الخطوة الأولى. الخطوة التالية لك.", heading: "الخطوة الثانية: إجازة {P}", intro: "مرحبًا {N}، تمت الموافقة على الخطوة الأولى من إجازة {P}، والخطوة الثانية لك لتقرر." },
    "leave-change-asked": { name: "تغيير إجازة موافق عليها", subject: "سأل {P} عن إجازة موافق عليها", preheader: "حتى تقرر، تبقى الأيام الموافق عليها محجوزة.", heading: "سأل {P} عن إجازة موافق عليها", intro: "مرحبًا {N}، سأل {P} عن إجازة تمت الموافقة عليها بالفعل." },
    "leave-decided": { name: "لإجازتك رد", subject: "لطلب إجازتك رد", preheader: "من {FROM} إلى {TO}. افتح الطلب لتراه.", heading: "لطلب إجازتك رد", intro: "مرحبًا {N}، صدر قرار بشأن طلب إجازتك." },
    "leave-cancelled": { name: "إجازة أُلغيت قبل القرار", subject: "ألغى {P} طلب إجازة", preheader: "لا شيء عليك فعله.", heading: "ألغى {P} طلب إجازة", intro: "مرحبًا {N}، ألغى {P} الإجازة التي طُلب منك أن تقرر بشأنها." },
    "leave-withdrawn": { name: "سحب إجازة موافق عليها", subject: "سُحبت إجازتك الموافق عليها", preheader: "من {FROM} إلى {TO}. عادت الأيام إلى رصيدك.", heading: "سُحبت إجازتك الموافق عليها", intro: "مرحبًا {N}، سُحبت إجازة كانت قد تمت الموافقة عليها لك. عادت الأيام إلى رصيدك." },
    "leave-sick-reported": { name: "شخص لن يحضر", subject: "{P} لن يحضر", preheader: "اعتبارًا من {FROM}. خطط لليوم دونه.", heading: "{P} لن يحضر", intro: "مرحبًا {N}، أبلغ {P} {APP} بأنه لن يحضر اعتبارًا من {FROM}." },
    "leave-sick-ended": { name: "شخص عاد", subject: "عاد {P}", preheader: "كان آخر يوم غياب {TO}.", heading: "عاد {P}", intro: "مرحبًا {N}، عاد {P}. كان آخر يوم غياب {TO}." },
    "leave-recorded": { name: "تسجيل غياب", subject: "سُجّل غياب لك", preheader: "من {FROM} إلى {TO}.", heading: "سُجّل غياب لك", intro: "مرحبًا {N}، سُجّل لك غياب من {FROM} إلى {TO}." },
    "leave-returned": { name: "أيام أُعيدت", subject: "عادت أيام من إجازتك إلى رصيدك", preheader: "افتح إجازاتك لترى أيّها.", heading: "عادت أيام إلى رصيدك", intro: "مرحبًا {N}، أُعيدت إليك بعض أيام إجازتك." },
    "leave-expiry": { name: "الأيام المتبقية لك", subject: "بشأن أيام الإجازة المتبقية لك", preheader: "يُرجى الاحتفاظ بهذه الرسالة: فهي سجلك لهذا الإشعار.", heading: "بشأن أيام الإجازة المتبقية لك", intro: "مرحبًا {N}، هناك إشعار بشأن الأيام المتبقية لك. افتح إجازاتك لتقرأه." },
    "leave-adjusted": { name: "أُعيد حساب إجازتك", subject: "حُدّثت إجازتك", preheader: "تغيرت أيام عملك أو شروطه.", heading: "حُدّثت إجازتك", intro: "مرحبًا {N}، تغيرت أيام عملك أو شروطه، لذا أُعيد حساب إجازتك." },
  },
  who: "من", firstDay: "اليوم الأول", lastDay: "اليوم الأخير", now: "الآن", askedFor: "المطلوب بدلًا من ذلك",
  open: "افتح الطلب", openMine: "افتح إجازاتي",
  linkOnly: "الرابط يفتح الطلب فقط. لا يُتخذ أي قرار حتى تختار في {APP}.",
  whyDecide: "لماذا وصلتك هذه الرسالة: أنت من يقرر هذا الطلب، أو تنوب عمّن يقرره.",
  whyYours: "لماذا وصلتك هذه الرسالة: تتعلق بإجازتك أنت.",
  changeLine: "طلب {P} تغيير الأيام إلى {NFROM} حتى {NTO}.", cancelLine: "طلب {P} التخلي عن هذه الإجازة.",
  stays: "حتى تقرر، تبقى الأيام الموافق عليها محجوزة.", nothingToDo: "لا شيء عليك فعله.",
  readWhy: "افتح الطلب لترى من قرر وما كُتب.",
  noDetail: "لا تذكر هذه الرسالة نوع الإجازة عن قصد.", footer: "{APP} · People Ops",
};

export const EMAIL_ZH_CN: Words = {
  kinds: {
    "leave-asked": { name: "待决定的休假", subject: "{P} 申请了休假", preheader: "{FROM} 至 {TO}。打开申请来决定。", heading: "{P} 申请了休假", intro: "{N}，您好：{P} 申请了休假，您可以决定。" },
    "leave-step": { name: "休假，第二步", subject: "第二步：{P} 的休假", preheader: "第一步已批准。下一步由您决定。", heading: "第二步：{P} 的休假", intro: "{N}，您好：{P} 的休假第一步已批准，第二步由您决定。" },
    "leave-change-asked": { name: "已批准休假的更改", subject: "{P} 就已批准的休假提出了申请", preheader: "在您决定之前，已批准的日期保持预订。", heading: "{P} 就已批准的休假提出了申请", intro: "{N}，您好：{P} 就一段已批准的休假提出了申请。" },
    "leave-decided": { name: "您的休假有了答复", subject: "您的休假申请有了答复", preheader: "{FROM} 至 {TO}。打开申请查看。", heading: "您的休假申请有了答复", intro: "{N}，您好：您的休假申请已有决定。" },
    "leave-cancelled": { name: "决定前取消的休假", subject: "{P} 取消了一项休假申请", preheader: "您无需做任何事。", heading: "{P} 取消了一项休假申请", intro: "{N}，您好：{P} 取消了原本请您决定的休假。" },
    "leave-withdrawn": { name: "已批准的休假被撤回", subject: "您已批准的休假被撤回", preheader: "{FROM} 至 {TO}。这些天已退回您的余额。", heading: "您已批准的休假被撤回", intro: "{N}，您好：为您批准的一段休假已被撤回。这些天已退回您的余额。" },
    "leave-sick-reported": { name: "有人不来", subject: "{P} 不来上班", preheader: "从 {FROM} 起。请安排好当天的工作。", heading: "{P} 不来上班", intro: "{N}，您好：{P} 已告知 {APP}，从 {FROM} 起不来上班。" },
    "leave-sick-ended": { name: "有人回来了", subject: "{P} 回来了", preheader: "最后一天缺勤是 {TO}。", heading: "{P} 回来了", intro: "{N}，您好：{P} 回来了。最后一天缺勤是 {TO}。" },
    "leave-recorded": { name: "已登记缺勤", subject: "已为您登记缺勤", preheader: "{FROM} 至 {TO}。", heading: "已为您登记缺勤", intro: "{N}，您好：已为您登记从 {FROM} 至 {TO} 的缺勤。" },
    "leave-returned": { name: "退回的天数", subject: "您的部分休假天数已退回余额", preheader: "打开您的休假查看是哪几天。", heading: "部分天数已退回余额", intro: "{N}，您好：您休假中的部分天数已退还给您。" },
    "leave-expiry": { name: "您剩余的天数", subject: "关于您剩余的休假天数", preheader: "请保留此邮件：它是您收到此通知的记录。", heading: "关于您剩余的休假天数", intro: "{N}，您好：有一份关于您剩余天数的通知。请打开您的休假阅读。" },
    "leave-adjusted": { name: "您的休假已重新计算", subject: "您的休假已更新", preheader: "您的工作日或条件有变。", heading: "您的休假已更新", intro: "{N}，您好：您的工作日或条件有变，因此您的休假已重新计算。" },
  },
  who: "谁", firstDay: "第一天", lastDay: "最后一天", now: "现在", askedFor: "改为申请",
  open: "打开申请", openMine: "打开我的休假",
  linkOnly: "此链接只会打开申请。在您于 {APP} 中选择之前，不会做出任何决定。",
  whyDecide: "您收到此邮件的原因：您负责决定此申请，或正在代理负责的人。",
  whyYours: "您收到此邮件的原因：这与您本人的休假有关。",
  changeLine: "{P} 申请将日期改为 {NFROM} 至 {NTO}。", cancelLine: "{P} 申请放弃这段休假。",
  stays: "在您决定之前，已批准的日期保持预订。", nothingToDo: "您无需做任何事。",
  readWhy: "打开申请，查看谁做了决定以及写了什么。",
  noDetail: "此邮件有意不注明休假类型。", footer: "{APP} · People Ops",
};

export const EMAIL_ZH_TW: Words = {
  kinds: {
    "leave-asked": { name: "待決定的休假", subject: "{P} 申請了休假", preheader: "{FROM} 至 {TO}。開啟申請來決定。", heading: "{P} 申請了休假", intro: "{N}，您好：{P} 申請了休假，您可以決定。" },
    "leave-step": { name: "休假，第二步", subject: "第二步：{P} 的休假", preheader: "第一步已核准。下一步由您決定。", heading: "第二步：{P} 的休假", intro: "{N}，您好：{P} 的休假第一步已核准，第二步由您決定。" },
    "leave-change-asked": { name: "已核准休假的變更", subject: "{P} 就已核准的休假提出了申請", preheader: "在您決定之前，已核准的日期保持預訂。", heading: "{P} 就已核准的休假提出了申請", intro: "{N}，您好：{P} 就一段已核准的休假提出了申請。" },
    "leave-decided": { name: "您的休假有了答覆", subject: "您的休假申請有了答覆", preheader: "{FROM} 至 {TO}。開啟申請查看。", heading: "您的休假申請有了答覆", intro: "{N}，您好：您的休假申請已有決定。" },
    "leave-cancelled": { name: "決定前取消的休假", subject: "{P} 取消了一項休假申請", preheader: "您無需做任何事。", heading: "{P} 取消了一項休假申請", intro: "{N}，您好：{P} 取消了原本請您決定的休假。" },
    "leave-withdrawn": { name: "已核准的休假被撤回", subject: "您已核准的休假被撤回", preheader: "{FROM} 至 {TO}。這些天已退回您的餘額。", heading: "您已核准的休假被撤回", intro: "{N}，您好：為您核准的一段休假已被撤回。這些天已退回您的餘額。" },
    "leave-sick-reported": { name: "有人不來", subject: "{P} 不來上班", preheader: "從 {FROM} 起。請安排好當天的工作。", heading: "{P} 不來上班", intro: "{N}，您好：{P} 已告知 {APP}，從 {FROM} 起不來上班。" },
    "leave-sick-ended": { name: "有人回來了", subject: "{P} 回來了", preheader: "最後一天缺勤是 {TO}。", heading: "{P} 回來了", intro: "{N}，您好：{P} 回來了。最後一天缺勤是 {TO}。" },
    "leave-recorded": { name: "已登記缺勤", subject: "已為您登記缺勤", preheader: "{FROM} 至 {TO}。", heading: "已為您登記缺勤", intro: "{N}，您好：已為您登記從 {FROM} 至 {TO} 的缺勤。" },
    "leave-returned": { name: "退回的天數", subject: "您的部分休假天數已退回餘額", preheader: "開啟您的休假查看是哪幾天。", heading: "部分天數已退回餘額", intro: "{N}，您好：您休假中的部分天數已退還給您。" },
    "leave-expiry": { name: "您剩餘的天數", subject: "關於您剩餘的休假天數", preheader: "請保留此郵件：它是您收到此通知的紀錄。", heading: "關於您剩餘的休假天數", intro: "{N}，您好：有一份關於您剩餘天數的通知。請開啟您的休假閱讀。" },
    "leave-adjusted": { name: "您的休假已重新計算", subject: "您的休假已更新", preheader: "您的工作日或條件有變。", heading: "您的休假已更新", intro: "{N}，您好：您的工作日或條件有變，因此您的休假已重新計算。" },
  },
  who: "誰", firstDay: "第一天", lastDay: "最後一天", now: "現在", askedFor: "改為申請",
  open: "開啟申請", openMine: "開啟我的休假",
  linkOnly: "此連結只會開啟申請。在您於 {APP} 中選擇之前，不會做出任何決定。",
  whyDecide: "您收到此郵件的原因：您負責決定此申請，或正在代理負責的人。",
  whyYours: "您收到此郵件的原因：這與您本人的休假有關。",
  changeLine: "{P} 申請將日期改為 {NFROM} 至 {NTO}。", cancelLine: "{P} 申請放棄這段休假。",
  stays: "在您決定之前，已核准的日期保持預訂。", nothingToDo: "您無需做任何事。",
  readWhy: "開啟申請，查看誰做了決定以及寫了什麼。",
  noDetail: "此郵件有意不註明休假類型。", footer: "{APP} · People Ops",
};
