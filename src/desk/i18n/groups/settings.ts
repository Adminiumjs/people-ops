/** Settings (comp D53). */
import { group } from "../group.ts";

export const settings = group({
  "settings.company": ["Company", "Firma", "Entreprise", "Firma", "Virksomhed", "公司", "公司", "الشركة"],
  "settings.name": ["Name", "Name", "Nom", "Název", "Navn", "名称", "名稱", "الاسم"],
  "settings.nameHint": ["Shown as “{company} People” on every screen and mail.", "Steht als „{company} People“ auf jeder Ansicht und jeder Mail.", "Affiché « {company} People » sur chaque écran et e-mail.", "Zobrazuje se jako „{company} People“ na každé obrazovce a v e-mailech.", "Vises som “{company} People” på alle skærme og mails.", "在每个页面和邮件中显示为“{company} People”。", "在每個頁面和郵件中顯示為「{company} People」。", "يظهر بصيغة «{company} People» في كل شاشة ورسالة."],
  "settings.replyTo": ["Reply-to address", "Antwortadresse", "Adresse de réponse", "Adresa pro odpovědi", "Svaradresse", "回复地址", "回覆地址", "عنوان الرد"],
  "settings.replyToHint": ["Where a reply to the app's mail goes.", "Wohin Antworten auf Mails der App gehen.", "Où vont les réponses aux e-mails de l'application.", "Kam jdou odpovědi na e-maily aplikace.", "Hvor svar på appens mails havner.", "回复本应用邮件时发送到的地址。", "回覆本應用程式郵件時寄送到的地址。", "إلى أين تذهب الردود على رسائل التطبيق."],
  "settings.replyToErr": ["That isn't an e-mail address we can use.", "Diese E-Mail-Adresse geht nicht.", "Cette adresse e-mail n'est pas utilisable.", "Tuto e-mailovou adresu nelze použít.", "Den e-mailadresse kan ikke bruges.", "该电子邮件地址无法使用。", "該電子郵件地址無法使用。", "لا يمكن استخدام عنوان البريد هذا."],
  "settings.language": ["Default language", "Standardsprache", "Langue par défaut", "Výchozí jazyk", "Standardsprog", "默认语言", "預設語言", "اللغة الافتراضية"],
  "settings.languageNone": ["Each person's own", "Die eigene jeder Person", "Celle de chaque personne", "Vlastní každé osoby", "Hver persons eget", "各人自己的语言", "各人自己的語言", "لغة كل شخص"],
  "settings.help": ["Sign-in help line", "Hilfe bei der Anmeldung", "Aide à la connexion", "Pomoc s přihlášením", "Hjælp til login", "登录帮助", "登入協助", "المساعدة في تسجيل الدخول"],
  "settings.helpField": ["Phone number or desk people can call", "Telefonnummer oder Anlaufstelle", "Numéro ou guichet à contacter", "Telefon nebo místo, kam se obrátit", "Telefonnummer eller sted at henvende sig", "可联系的电话或服务台", "可聯絡的電話或服務台", "رقم هاتف أو مكتب يمكن التواصل معه"],
  "settings.helpHint": ["Printed on every sign-in slip.", "Steht auf jedem Anmeldezettel.", "Imprimé sur chaque fiche de connexion.", "Tiskne se na každý přihlašovací lístek.", "Trykkes på hver login-seddel.", "打印在每张登录单上。", "列印在每張登入單上。", "يُطبع على كل قسيمة دخول."],
  "settings.helpNone": ["Until you set one, slips carry no help line.", "Bis dahin steht auf den Zetteln keine Hilfe.", "En attendant, les fiches n'indiquent aucune aide.", "Dokud ji nenastavíte, lístky žádnou pomoc neuvádějí.", "Indtil da står der ingen hjælp på sedlerne.", "在设置之前，登录单上没有帮助信息。", "在設定之前，登入單上沒有協助資訊。", "إلى أن تضبطه، لا تحمل القسائم أي رقم مساعدة."],
  "settings.away": ["Who sees “Away”", "Wer „Abwesend“ sieht", "Qui voit « Absent »", "Kdo vidí „Pryč“", "Hvem ser “Væk”", "谁能看到“不在”", "誰能看到「不在」", "من يرى «غائب»"],
  "settings.away.team": ["Their team and their place", "Ihr Team und ihr Ort", "Son équipe et son site", "Jejich tým a místo", "Deres team og sted", "其团队和地点", "其團隊和地點", "فريقه ومكانه"],
  "settings.away.everyone": ["Everyone", "Alle", "Tout le monde", "Všichni", "Alle", "所有人", "所有人", "الجميع"],
  "settings.away.teamSub": ["People in the same team or the same place.", "Personen im selben Team oder am selben Ort.", "Les personnes de la même équipe ou du même site.", "Lidé ze stejného týmu nebo místa.", "Personer i samme team eller på samme sted.", "同一团队或同一地点的人。", "同一團隊或同一地點的人。", "الأشخاص في الفريق نفسه أو المكان نفسه."],
  "settings.away.everyoneSub": ["Everyone in the company.", "Alle in der Firma.", "Toute l'entreprise.", "Všichni ve firmě.", "Alle i virksomheden.", "公司所有人。", "公司所有人。", "كل من في الشركة."],
  "settings.away.never": ["Either way, colleagues see “Away” only: never why, never until when.", "So oder so sehen Kollegen nur „Abwesend“: nie warum, nie bis wann.", "Dans tous les cas, les collègues ne voient que « Absent » : jamais pourquoi, jamais jusqu'à quand.", "V každém případě kolegové vidí jen „Pryč“: nikdy proč ani do kdy.", "Uanset hvad ser kolleger kun “Væk”: aldrig hvorfor, aldrig til hvornår.", "无论哪种，同事只会看到“不在”：不显示原因，也不显示到何时。", "無論哪種，同事只會看到「不在」：不顯示原因，也不顯示到何時。", "في الحالتين لا يرى الزملاء إلا «غائب»: لا السبب ولا حتى متى."],
  "settings.save": ["Save", "Speichern", "Enregistrer", "Uložit", "Gem", "保存", "儲存", "حفظ"],
  "settings.undo": ["Undo changes", "Änderungen verwerfen", "Annuler les modifications", "Zrušit změny", "Fortryd ændringer", "撤销更改", "復原變更", "تراجع عن التغييرات"],
  "settings.saved": ["Settings saved.", "Einstellungen gespeichert.", "Paramètres enregistrés.", "Nastavení uloženo.", "Indstillinger gemt.", "设置已保存。", "設定已儲存。", "حُفظت الإعدادات."],
  "settings.nothing": ["Nothing has changed.", "Nichts hat sich geändert.", "Rien n'a changé.", "Nic se nezměnilo.", "Intet er ændret.", "没有任何更改。", "沒有任何變更。", "لم يتغير شيء."],
});
