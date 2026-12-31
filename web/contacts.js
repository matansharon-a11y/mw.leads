// MWP Leads · Contacts tab: past clients and the whole Contact List, in priority order, with a call log.
// Stands alone: load it after app.js. It adds a "Leads / Contacts" switch and changes nothing in the leads list.
(function () {
  "use strict";
  if (window.mwpContacts) return;
  var CFG = window.MWPL_CONFIG || {}, home = document.getElementById("home"), app = document.getElementById("app");
  if (!home || !app || !CFG.supabaseUrl) return;
  var S = { on: false, tab: "",  q: "", status: "", group: "", max: 60, rows: null, at: 0, busy: false, err: "", open: null, log: null, logErr: false, saving: false };
  var $ = function (id) { return document.getElementById(id); };
  var get = function (k) { try { return localStorage.getItem(k); } catch (_) { return null; } };
  var put = function (k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) {} };
  var he = function () { var l = get("mwpl.lang"); return l ? l === "he" : app.dir === "rtl"; };
  var L = function (h, e) { return he() ? h : e; };
  var esc = function (x) { return String(x == null ? "" : x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var WA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8.3 19z"/><path d="M8.8 8.5c0 3.5 3 6.5 6.5 6.5l.7-1.7-2-1-1 .8c-1-.5-1.7-1.2-2.2-2.2l.8-1-1-2z" fill="currentColor" stroke="none"/></svg>';
  var PHONE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 3.2 9 3l1.8 4.6-2.2 1.7a12 12 0 0 0 6.1 6.1l1.7-2.2L21 15l-.2 2.4a3 3 0 0 1-3.2 2.8C10 19.6 4.4 14 3.8 6.4a3 3 0 0 1 2.8-3.2z"/></svg>';
  var ST = { "To call first": ["להתקשר קודם", ""], "To call later": ["להתקשר בהמשך", ""], "No answer": ["אין מענה", "st-na"], "Call back": ["לחזור אליו", "st-talk"], "Talked": ["דיברנו", "st-new"], "Interested": ["מתעניין", "st-commit"], "Registered": ["נרשם", "st-won"], "Not relevant": ["לא רלוונטי", "st-lost"], "Do not call": ["לא להתקשר", "st-qual"], "On Leads board": ["בלוח הלידים", ""], "Lost lead": ["ליד סגור", ""], "Hold: macro cancelled": ["בהמתנה: מאקרו בוטל", ""], "No phone": ["אין טלפון", ""], "Team or test": ["צוות או בדיקה", ""] };
  var GR = { "1 Jerusalem hills": "הרי ירושלים", "2 Dead Sea last winter": "ים המלח, חורף שעבר", "3 Dead Sea autumn 2026": "ים המלח, סתיו 2026", "4 Other free activities": "פעילויות חינם אחרות", "5 Past travellers": "מטיילי עבר", "6 Workshops in Israel": "סדנאות בארץ", "7 Open leads": "לידים פתוחים", "8 Past requests": "פניות עבר", "9 Lost, worth another call": "נסגרו, שווה עוד שיחה", "10 Already booked": "כבר רשומים", "11 Asked about a tour": "התעניינו במסע", "12 Photo community 2025-26": "קהילת הצילום 2025-26", "13 Raptors campaign": "קמפיין הנשרים", "14 Asked about Israel trips": "התעניינו בסיורים בארץ", "15 Macro only": "מאקרו בלבד", "16 Joined our list": "הצטרפו לרשימה", "17 Abroad and other": "חו״ל ואחר" };
  var POT = { High: "גבוה", Medium: "בינוני", Low: "נמוך" };
  var RESULTS = ["No answer", "Call back", "Talked", "Interested", "Registered", "Not relevant", "Do not call"];
  var WAIT = { "To call first": 1, "To call later": 1, "No answer": 1, "Call back": 1 }; // still to be called
  var NOCALL = { "Do not call": 1, "Lost lead": 1, "Hold: macro cancelled": 1, "Team or test": 1 }; // no Call button
  var st = function (s) { return ST[s] ? L(ST[s][0], s) : s || ""; };
  var gr = function (g) { return he() && GR[g] ? GR[g] : String(g || "").replace(/^\d+ /, ""); };

  function ymd(ms) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(ms); }
  function sunday() { var t = Date.parse(ymd(Date.now()) + "T12:00:00Z"); return new Date(t - new Date(t).getUTCDay() * 864e5).toISOString().slice(0, 10); }
  function when(ms) { return new Intl.DateTimeFormat(he() ? "he-IL" : "en-GB", { timeZone: "Asia/Jerusalem", weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }).format(ms); }
  function dm(d) { return d ? d.slice(8, 10) + "." + d.slice(5, 7) : ""; }
  function e164(raw) {
    var p = String(raw || "").trim(), d = p.replace(/\D/g, ""); if (!d) return "";
    if (p.charAt(0) === "+") return "+" + d; if (d.indexOf("00") === 0) return "+" + d.slice(2);
    if (/^0\d{8,9}$/.test(d)) return "+972" + d.slice(1); if (/^5\d{8}$/.test(d)) return "+972" + d; if (/^972\d{8,9}$/.test(d)) return "+" + d;
    return d.length >= 10 ? "+" + d : "";
  }
  function show(e) { return /^\+972\d{9}$/.test(e) ? "0" + e.slice(4, 6) + "-" + e.slice(6, 9) + "-" + e.slice(9) : e; }

  function token() { // the app's own sign-in, kept fresh by app.js
    try { var v = JSON.parse(localStorage.getItem("sb-" + new URL(CFG.supabaseUrl).hostname.split(".")[0] + "-auth-token")); return v.access_token || (v.currentSession && v.currentSession.access_token) || ""; } catch (_) { return ""; }
  }
  function api(body) {
    var t = token(); if (!t) return Promise.reject(new Error("signin"));
    return fetch(CFG.supabaseUrl + "/functions/v1/contacts", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + t, apikey: CFG.supabaseAnonKey }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) { var e = new Error(j.code || j.error || "HTTP " + r.status); e.data = j; throw e; } return j; }); });
  }
  function why(e) {
    var c = e && e.message;
    if (c === "no_own_token" || c === "own_token_refused") return L("חיבור ה-monday האישי שלך עוד לא מוגדר, אז השמירה לא עברה.", "Your own monday connection isn't set up yet, so this wasn't saved.");
    if (c === "half_saved") return L("ההערה נשמרה, אבל הסטטוס לא. נסו לבחור אותו שוב.", "The note was saved, but not the status. Choose it again.");
    if (c === "bad_time") return L("בוחרים יום ושעה שעוד לא עברו.", "Choose a day and time that haven't passed.");
    if (c === "signin") return L("צריך להתחבר מחדש.", "Please sign in again.");
    return L("זה לא נשמר. נסו שוב.", "That wasn't saved. Try again.");
  }
  var tt = 0;
  function toast(t, bad) { var x = $("toast"); if (!x) return; x.hidden = false; x.firstElementChild.textContent = t; x.firstElementChild.className = bad ? "bad" : ""; clearTimeout(tt); tt = setTimeout(function () { x.hidden = true; }, bad ? 5000 : 2200); }

  function load(force) {
    if (S.busy || (!force && S.rows && Date.now() - S.at < 60000)) return;
    S.busy = true; S.err = ""; draw();
    api({ op: "list" }).then(function (j) { S.rows = j.contacts.sort(function (a, b) { return (a.order || 1e9) - (b.order || 1e9) || a.name.localeCompare(b.name); }); S.at = Date.now(); if (!S.tab) S.tab = S.rows.some(inTab.week) ? "week" : S.rows.some(inTab.next) ? "next" : "first"; })
      .catch(function (e) { S.err = e.message === "signin" ? why(e) : L("הרשימה לא נטענה.", "The list didn't load."); })
      .then(function () { S.busy = false; draw(); });
  }
  var inTab = {
    week: function (c) { return c.week === sunday() && WAIT[c.status]; },
    next: function (c) { return c.week > sunday() && WAIT[c.status]; },
    first: function (c) { return c.status === "To call first"; },
    back: function (c) { return c.status === "Call back" || c.status === "No answer"; },
    appt: function (c) { return c.next > 0; },
    all: function () { return true; }
  };
  function hits() {
    var q = S.q.trim().toLowerCase(), qd = q.replace(/\D/g, "").replace(/^(972|0)/, "");
    var r = (S.rows || []).filter(function (c) {
      if (q) return [c.name, c.interest, c.done, c.talk, c.notes, c.tours].join(" ").toLowerCase().indexOf(q) >= 0 || (qd.length > 3 && String(c.phone || "").replace(/\D/g, "").indexOf(qd) >= 0);
      return inTab[S.tab](c) && (S.tab !== "all" || ((!S.status || c.status === S.status) && (!S.group || c.group === S.group)));
    });
    return !q && S.tab === "appt" ? r.sort(function (a, b) { return a.next - b.next; }) : r;
  }
  function rowHtml(c) {
    var e = e164(c.phone), can = e && !NOCALL[c.status], late = c.next > 0 && c.next < Date.now();
    return '<div class="row"><button type="button" class="open" data-ct="' + esc(c.id) + '"><span class="av ct-av ct-' + esc(c.pot || "Low") + '">' + (c.order || "–") + '</span><span class="txt"><b>' + esc(c.name) + "</b>" + (can ? '<small class="ct-n"><bdi dir="ltr">' + esc(show(e)) + "</bdi></small>" : "") + "<small>" + esc(c.done || c.interest || gr(c.group)) + '</small><small class="stamp">' + esc(st(c.status) + (c.date ? " · " + dm(c.date) : "")) + "</small>" + (c.next > 0 ? '<small class="ct-ap' + (late ? " late" : "") + '">' + esc((late ? L("עבר הזמן: ", "Overdue: ") : L("פגישה: ", "Appointment: ")) + when(c.next)) + "</small>" : "") + "</span></button>" +
      (can ? '<span class="ct-act"><a class="ring" href="tel:' + esc(e) + '" data-ctcall="' + esc(c.id) + '" aria-label="' + esc(L("חיוג אל ", "Call ") + c.name) + '">' + PHONE + '</a><a class="ring ct-wa" href="https://wa.me/' + e.slice(1) + '" target="_blank" rel="noopener" aria-label="' + esc("WhatsApp: " + c.name) + '">' + WA + "</a></span>" : '<span class="ring off" aria-hidden="true">' + PHONE + "</span>") + "</div>";
  }
  function opts(key, names, all) {
    var n = {}; (S.rows || []).forEach(function (c) { if (c[key]) n[c[key]] = (n[c[key]] || 0) + 1; });
    return '<option value="">' + all + "</option>" + Object.keys(names).filter(function (k) { return n[k]; }).map(function (k) { return '<option value="' + esc(k) + '"' + (S[key] === k ? " selected" : "") + ">" + esc(key === "status" ? st(k) : gr(k)) + " (" + n[k] + ")</option>"; }).join("");
  }
  function draw() {
    var sw = home.querySelector(".ct-sw"); if (!sw) return;
    sw.innerHTML = '<button type="button" data-ctsw="0" class="' + (S.on ? "" : "on") + '">' + L("לידים", "Leads") + '</button><button type="button" data-ctsw="1" class="' + (S.on ? "on" : "") + '">' + L("אנשי קשר", "Contacts") + "</button>";
    home.classList.toggle("ct-on", S.on); if (!S.on) return;
    var q = $("ctQ"); q.placeholder = L("חיפוש שם, טלפון או מסע", "Search a name, phone or tour");
    var body = $("ctBody"), h = "";
    if (!S.rows) { body.innerHTML = S.err ? '<div class="empty">' + esc(S.err) + '<br><br><button type="button" class="soft" data-ctre="1">' + L("לנסות שוב", "Try again") + "</button></div>" : '<p class="ct-info">' + L("טוען את אנשי הקשר מ-monday, כ-15 שניות…", "Loading the contacts from monday, about 15 seconds…") + '</p><div class="skel"></div><br><div class="skel"></div><br><div class="skel"></div>'; return; }
    var cnt = function (t) { return S.rows.filter(inTab[t]).length; };
    var tabs = [["week", L("השבוע", "This week")]]; if (cnt("next")) tabs.push(["next", L("שבוע הבא", "Next week")]);
    tabs.push(["first", L("להתקשר קודם", "Call first")], ["back", L("לחזור אליהם", "Call back")], ["appt", L("פגישות", "Appointments")], ["all", L("כל אנשי הקשר", "All contacts")]);
    h += '<div class="ct-tabs" role="tablist">' + tabs.map(function (t) { var on = !S.q && S.tab === t[0]; return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? "on" : "") + '" data-cttab="' + t[0] + '">' + t[1] + " " + cnt(t[0]) + "</button>"; }).join("") + "</div>";
    if (!S.q && S.tab === "all") h += '<div class="ct-f"><select data-ctf="status" aria-label="' + L("סטטוס", "Status") + '">' + opts("status", ST, L("כל הסטטוסים", "All statuses")) + '</select><select data-ctf="group" aria-label="' + L("קבוצה", "Group") + '">' + opts("group", GR, L("כל הקבוצות", "All groups")) + "</select></div>";
    if (!S.q && S.tab === "week") {
      var wk = S.rows.filter(function (c) { return c.week === sunday(); }), left = wk.filter(function (c) { return WAIT[c.status]; }).length;
      if (wk.length) h += '<p class="ct-info">' + L("השבוע מ-" + dm(sunday()) + ": " + (wk.length - left) + " מתוך " + wk.length + " שיחות הושלמו", "Week of " + dm(sunday()) + ": " + (wk.length - left) + " of " + wk.length + " done") + "</p>";
    }
    var r = hits();
    h += r.length ? '<div class="ct-list">' + r.slice(0, S.max).map(rowHtml).join("") + "</div>" : '<div class="empty">' + (S.q ? L("לא נמצא אף אחד.", "Nobody found.") : S.tab === "appt" ? L("אין פגישות קבועות.", "No appointments set.") : S.tab === "week" ? L("אין עוד שיחות מתוכננות לשבוע הזה.", "No more calls planned for this week.") : L("אין כאן אף אחד כרגע.", "Nobody here right now.")) + "</div>";
    if (r.length > S.max) h += '<button type="button" class="later" data-ctmore="1">' + L("להציג עוד", "Show more") + " (" + (r.length - S.max) + ")</button>";
    if (S.err) h = '<div class="banner">' + esc(S.err) + "</div>" + h;
    body.innerHTML = h;
  }

  function cur() { return (S.rows || []).find(function (c) { return c.id === S.open; }); }
  function layers() { try { window.parent.dispatchEvent(new Event("mwp:layers")); } catch (_) {} }
  function open(id) { S.open = id; S.log = null; S.logErr = false; person(true); loadLog(id); layers(); }
  function loadLog(id) { api({ op: "log", id: id }).then(function (j) { if (S.open === id) { S.log = j.log; var c = cur(), was = c && [c.status, c.date, c.next].join(); if (c && j.contact) { ["status", "date", "next", "phone", "talk", "notes"].forEach(function (k) { c[k] = j.contact[k]; }); if (was !== [c.status, c.date, c.next].join()) return person(false); } logDraw(); } }).catch(function () { if (S.open === id) { S.logErr = true; logDraw(); } }); }
  function close() { S.open = null; var p = $("ctP"); if (p) p.hidden = true; draw(); layers(); }
  function box(t, v) { return v ? '<div class="ct-box"><small>' + t + "</small>" + esc(v) + "</div>" : ""; }
  function person(top) {
    var c = cur(), p = $("ctP"); if (!c) return close();
    var e = e164(c.phone), no = NOCALL[c.status], ta = $("ctNote"), draft = ta && !top ? ta.value : get("mwpl.ctdraft." + c.id) || "";
    var pick = !top && $("ctD") ? [$("ctD").value, $("ctT").value] : null; // a day being chosen stays when the page redraws
    p.hidden = false;
    p.innerHTML = '<div class="col"><button type="button" class="back" data-ctclose="1">' + L("סגירה", "Close") + '</button><h2 class="name">' + esc(c.name) + "</h2>" +
      '<div class="about">' + esc([c.order ? "#" + c.order : "", gr(c.group), c.pot ? L("פוטנציאל " + POT[c.pot], c.pot + " potential") : ""].filter(Boolean).join(" · ")) + "</div>" +
      '<div class="flag">' + esc(st(c.status) + (c.date ? " · " + dm(c.date) : "")) + "</div>" +
      (no ? "" : e ? '<a class="giant" href="tel:' + esc(e) + '">' + PHONE + "<span>" + L("חיוג", "Call") + "<small>" + esc(show(e)) + '</small></span></a><div class="two"><a class="soft" href="https://wa.me/' + e.slice(1) + '" target="_blank" rel="noopener">WhatsApp</a><button type="button" class="soft" data-ctcopy="' + esc(e) + '">' + L("העתקת מספר", "Copy number") + "</button></div>" : '<div class="giant off">' + L("אין מספר טלפון תקין", "No valid phone number") + "</div>") +
      box(L("על מה לדבר", "Talk about"), c.talk) + box(L("מה עשו איתנו", "Client history"), c.done) + box(L("הרשמות", "Registrations"), [c.tours, c.past, c.booking].filter(Boolean).join("\n")) + box(L("התעניינו ב", "Interested in"), c.interest) + box(L("הערות כלליות", "General notes"), c.notes) +
      apptHtml(c, no) + '<textarea id="ctNote" placeholder="' + L("מה היה בשיחה?", "What was said?") + '"></textarea><div class="q">' + L("איך הייתה השיחה?", "How did it go?") + '</div><div class="two ct-res">' +
      RESULTS.map(function (r) { return '<button type="button" class="big ' + ST[r][1] + (r === c.status ? " cur" : "") + (r === "Do not call" ? " wide" : "") + '" data-ctres="' + r + '">' + esc(st(r)) + "</button>"; }).join("") + '</div><button type="button" class="dark" data-ctres="">' + L("שמירת הערה בלבד", "Save the note only") + '</button><div class="q">' + L("יומן שיחות", "Call log") + '</div><div class="hist" id="ctLog"></div><a class="mon" target="_blank" rel="noopener" href="https://matanwildphotography.monday.com/boards/5101269283/pulses/' + esc(c.id) + '">' + L("פתיחה ב-monday", "Open in monday") + "</a></div>";
    $("ctNote").value = draft; if (pick && $("ctD")) { $("ctD").value = pick[0]; $("ctT").value = pick[1]; } logDraw(); if (top) p.scrollTop = 0;
  }
  function gcal(c) { // opens Google Calendar with the appointment filled in; nothing is saved there until the person saves it
    var f = function (ms) { return new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ""); };
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(L("שיחה: ", "Call: ") + c.name) + "&dates=" + f(c.next) + "/" + f(c.next + 18e5) + "&ctz=Asia/Jerusalem&details=" + encodeURIComponent([show(e164(c.phone)), c.talk].filter(Boolean).join("\n"));
  }
  function apptHtml(c, no) {
    if (no) return "";
    var set = c.next > 0;
    return '<div class="ct-box ct-appt"><small>' + L("פגישה או שיחה הבאה", "Appointment or next call") + "</small>" + (set ? "<b>" + esc(when(c.next)) + '</b><div class="two"><a class="soft" target="_blank" rel="noopener" href="' + esc(gcal(c)) + '">' + L("הוספה ליומן Google", "Add to Google Calendar") + '</a><button type="button" class="soft" data-ctuns="1">' + L("ביטול הפגישה", "Cancel it") + "</button></div>" : "") +
      '<div class="ct-dt"><input type="date" id="ctD" min="' + ymd(Date.now()) + '" aria-label="' + L("יום", "Day") + '"><input type="time" id="ctT" step="900" aria-label="' + L("שעה", "Time") + '"></div><button type="button" class="soft ct-set" data-ctset="1">' + (set ? L("שינוי המועד", "Change the time") : L("קביעת פגישה", "Schedule")) + "</button></div>";
  }
  function plan(off) {
    var c = cur(); if (!c || S.saving) return;
    var d = $("ctD").value, t = $("ctT").value; if (!off && (!d || !t)) return toast(L("בוחרים יום ושעה.", "Choose a day and a time."), true);
    var note = $("ctNote").value.trim(); S.saving = true;
    api(off ? { op: "unschedule", id: c.id } : { op: "schedule", id: c.id, date: d, time: t, note: note }).then(function (j) {
      Object.assign(c, j.fields); if (!off) put("mwpl.ctdraft." + c.id, null);
      toast(off ? L("הפגישה בוטלה", "Cancelled") : L("נקבע: ", "Set: ") + when(c.next));
      if (S.open === c.id) { if (!off) $("ctNote").value = $("ctD").value = $("ctT").value = ""; if (j.entry) S.log = [j.entry].concat(S.log || []); person(false); }
    }).catch(function (e) { toast(why(e), true); }).then(function () { S.saving = false; });
  }
  function logDraw() {
    var x = $("ctLog"); if (!x) return;
    x.innerHTML = S.logErr ? '<div class="hi muted">' + L("היומן לא נטען.", "The log didn't load.") + "</div>" : !S.log ? '<div class="hi muted">' + L("טוען…", "Loading…") + "</div>" : !S.log.length ? '<div class="hi muted">' + L("עוד אין שיחות רשומות.", "No calls logged yet.") + "</div>" :
      S.log.map(function (u) { return '<div class="hi"><div class="ht">' + esc(u.text) + "</div><small>" + esc(u.by) + " · " + esc(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(u.at)) + "</small></div>"; }).join("");
  }
  function save(result) {
    var c = cur(), note = $("ctNote").value.trim(); if (!c || S.saving) return;
    if (!result && !note) return toast(L("כתבו קודם הערה.", "Write a note first."), true);
    if (result === "Do not call" && !window.confirm(L("לסמן שלא להתקשר יותר אל " + c.name + "?", "Mark " + c.name + " as do not call?"))) return;
    S.saving = true; document.querySelectorAll("#ctP [data-ctres]").forEach(function (b) { b.disabled = true; });
    api({ op: "save", id: c.id, result: result || null, note: note }).then(function (j) {
      Object.assign(c, j.fields); put("mwpl.ctdraft." + c.id, null); toast(L("נשמר", "Saved"));
      if (S.open === c.id) { if (result) close(); else { $("ctNote").value = ""; S.log = [j.entry].concat(S.log || []); person(false); } }
    }).catch(function (e) {
      if (e.message === "half_saved") { put("mwpl.ctdraft." + c.id, null); if (S.open === c.id) { $("ctNote").value = ""; S.log = [e.data.entry].concat(S.log || []); logDraw(); } }
      toast(why(e), true);
    }).then(function () { S.saving = false; document.querySelectorAll("#ctP [data-ctres]").forEach(function (b) { b.disabled = false; }); });
  }

  // put it on the page
  var col = home.querySelector(".col"), sw = document.createElement("div"), ct = document.createElement("div"), p = document.createElement("div");
  sw.className = "ct-sw"; ct.id = "ct"; ct.innerHTML = '<input class="search" id="ctQ" type="search" autocomplete="off"><div id="ctBody"></div>'; p.id = "ctP"; p.className = "gut"; p.hidden = true;
  col.insertBefore(sw, col.querySelector(".hd").nextSibling); col.insertBefore(ct, sw.nextSibling); app.insertBefore(p, $("toast"));
  $("ctQ").addEventListener("input", function (ev) { S.q = ev.target.value; S.max = 60; draw(); });
  app.addEventListener("input", function (ev) { if (ev.target.id === "ctNote" && S.open) put("mwpl.ctdraft." + S.open, ev.target.value || null); });
  app.addEventListener("change", function (ev) { var k = ev.target.dataset && ev.target.dataset.ctf; if (k) { S[k] = ev.target.value; S.max = 60; draw(); } });
  app.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-ctsw],[data-cttab],[data-ct],[data-ctcall],[data-ctmore],[data-ctre],[data-ctclose],[data-ctcopy],[data-ctres],[data-ctset],[data-ctuns]"); if (!b) return; var d = b.dataset;
    if (d.ctsw != null) { S.on = d.ctsw === "1"; put("mwpl.contacts", S.on ? "1" : null); draw(); if (S.on) load(); }
    else if (d.cttab) { S.tab = d.cttab; S.q = ""; $("ctQ").value = ""; S.max = 60; draw(); load(); }
    else if (d.ct) open(d.ct);
    else if (d.ctcall) open(d.ctcall); // the phone dials, and the person's screen waits for the result
    else if (d.ctmore) { S.max += 100; draw(); }
    else if (d.ctre) load(true);
    else if (d.ctclose) close();
    else if (d.ctcopy) { var t = show(d.ctcopy); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast(L("המספר הועתק", "Number copied")); }, function () { toast(t); }); }
    else if (d.ctset) plan(false);
    else if (d.ctuns) { if (window.confirm(L("לבטל את הפגישה?", "Cancel this appointment?"))) plan(true); }
    else if (d.ctres != null) save(d.ctres);
  });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && S.open) close(); });
  new MutationObserver(function () { draw(); if (S.open) person(false); }).observe(app, { attributes: true, attributeFilter: ["dir"] });
  new MutationObserver(function () { if (!home.hidden && S.on) load(); }).observe(home, { attributes: true, attributeFilter: ["hidden"] });
  setInterval(function () { if (S.on && !S.open && !home.hidden && !document.hidden && Date.now() - S.at > 180000) load(true); }, 30000);
  // the Hub's Back button closes an open person first
  try { var m = window.mwpl; if (m && m.layers) { var was = m.layers; m.layers = function () { return was.call(m).concat(S.open ? [{ close: close }] : []); }; } } catch (_) {}
  window.mwpContacts = { open: open, close: close, reload: function () { load(true); } };
  if (window.MWPC_ONLY) { sw.hidden = true; S.on = true; } else S.on = get("mwpl.contacts") === "1"; // MWPC_ONLY: contacts.html, the page without the leads list
  draw(); if (S.on && !home.hidden) load();
})();
