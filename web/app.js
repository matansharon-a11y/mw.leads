// MWP Leads: Matan's page, moved out of Claude. The screens, ranking and buttons are his,
// unchanged. What changed: the list comes from Supabase (kept in sync with monday by the
// `sync` function every minute) and each press goes through the `act` function.
const CFG = window.MWPL_CONFIG || {};
const sb = window.__MWPL_MOCK || (await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm"))
  .createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce" } });

const BOARD = 5100640869;
const ST = [
  { k: "New Lead", c: "new", he: "ליד חדש", en: "New" },
  { k: "In conversation", c: "talk", he: "בשיחה", en: "In conversation" },
  { k: "Qualified", c: "qual", he: "מתאים", en: "Qualified" },
  { k: "Offer sent", c: "offer", he: "נשלחה הצעה", en: "Offer sent" },
  { k: "Committed", c: "commit", he: "התחייב/ה", en: "Committed" },
  { k: "Won", c: "won", he: "נרשם/ה", en: "Won" },
  { k: "Future", c: "future", he: "לעתיד", en: "Later" },
  { k: "Lost", c: "lost", he: "לא רלוונטי", en: "Lost" }];
const STM = {}; ST.forEach((s) => { STM[s.k] = s; });
const LOST = [["Price", "מחיר"], ["Dates", "תאריכים"], ["Not a fit", "לא מתאים"], ["No response", "אין מענה"], ["Other", "אחר"]];
const OPEN = ["New Lead", "In conversation", "Qualified", "Offer sent", "Committed"];
const S = { inFocus: null, tab: 0, lang: "en", leads: new Map(), locks: new Map(), hist: [], hb: 0, q: "", open: null, user: null, me: null, syncing: false, syncAt: 0, metaAt: 0, dbReady: false, err: null, later: false };
try { const sl = localStorage.getItem("mwpl.lang"); S.lang = sl || ((navigator.language || "").slice(0, 2) === "he" ? "he" : "en"); } catch (_) {}
function L(he, en) { return S.lang === "he" ? he : en; }
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
// every time and day in MWP Leads is Israel time, whoever is looking (Jeinna, 11 Nov 2026)
const TZ = "Asia/Jerusalem";
function ilParts(ms) {
  return Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
}
function ilOffset(ms) { const p = ilParts(ms); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000; }
// the moment today began in Israel
function dayStart() { const p = ilParts(Date.now()), mid = Date.UTC(+p.year, +p.month - 1, +p.day); return mid - ilOffset(mid); }
// a moment's date in Israel, "YYYY-MM-DD"
function iso(d) { const p = ilParts(+d); return p.year + "-" + p.month + "-" + p.day; }
function ago(ms) {
  if (!ms) return "";
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return L("עכשיו", "just now");
  if (m < 60) return L("לפני " + m + " דק׳", m + " min ago");
  const h = Math.round(m / 60);
  if (h < 24) return L("לפני " + h + " שע׳", h + " h ago");
  const d = Math.round(h / 24);
  return d === 1 ? L("אתמול", "yesterday") : L("לפני " + d + " ימים", d + " days ago");
}
function tel(raw) {
  const d = String(raw || "").replace(/[^\d+]/g, "");
  if (d.replace(/\D/g, "").length < 7) return null;
  if (d[0] === "+") return d;
  if (d.indexOf("00") === 0) return "+" + d.slice(2);
  if (d.indexOf("972") === 0 && d.length >= 11) return "+" + d;
  if (d[0] === "0") return "+972" + d.slice(1);
  if (d.length === 8 || d.length === 9) return "+972" + d;
  if (d.length === 10) return "+1" + d;
  return "+" + d;
}
// a lead whose phone isn't Israeli (Jeinna, 16 Nov 2026: international leads are handled apart, so the screen says so)
const CC = [["1", "ארה״ב/קנדה", "US/Canada"], ["44", "בריטניה", "UK"], ["49", "גרמניה", "Germany"], ["33", "צרפת", "France"], ["39", "איטליה", "Italy"], ["34", "ספרד", "Spain"],
  ["31", "הולנד", "Netherlands"], ["41", "שווייץ", "Switzerland"], ["43", "אוסטריה", "Austria"], ["32", "בלגיה", "Belgium"], ["353", "אירלנד", "Ireland"], ["351", "פורטוגל", "Portugal"],
  ["30", "יוון", "Greece"], ["46", "שוודיה", "Sweden"], ["47", "נורווגיה", "Norway"], ["45", "דנמרק", "Denmark"], ["48", "פולין", "Poland"], ["7", "רוסיה/קזחסטן", "Russia/Kazakhstan"],
  ["380", "אוקראינה", "Ukraine"], ["61", "אוסטרליה", "Australia"], ["64", "ניו זילנד", "New Zealand"], ["27", "דרום אפריקה", "South Africa"], ["91", "הודו", "India"], ["65", "סינגפור", "Singapore"],
  ["852", "הונג קונג", "Hong Kong"], ["86", "סין", "China"], ["81", "יפן", "Japan"], ["55", "ברזיל", "Brazil"], ["52", "מקסיקו", "Mexico"], ["54", "ארגנטינה", "Argentina"], ["971", "איחוד האמירויות", "UAE"]]
  .sort((a, b) => b[0].length - a[0].length);
function intl(l) {
  const e = tel(l && l.phone); if (!e || e.indexOf("+972") === 0) return null;
  const c = CC.find((x) => e.indexOf("+" + x[0]) === 0);
  return { code: c ? "+" + c[0] : e.slice(0, 4), country: c ? L(c[1], c[2]) : "" };
}
function telShow(e) { if (!e) return ""; if (e.indexOf("+972") === 0) { const r = "0" + e.slice(4); return r.length === 10 ? r.slice(0, 3) + "-" + r.slice(3, 6) + "-" + r.slice(6) : r; } return e; }
// WhatsApp: on a phone, the WhatsApp app; on a computer, WhatsApp Web in the browser (Jeinna, 26 Nov 2026: wa.me on
// a computer opened the WhatsApp desktop app, which wasn't signed in, and asked to register)
const ON_COMPUTER = (() => { try { return matchMedia("(hover: hover) and (pointer: fine)").matches && !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent); } catch (_) { return false; } })();
function waLink(e164, text) {
  const n = String(e164 || "").replace(/^\+/, "");
  return ON_COMPUTER
    ? "https://web.whatsapp.com/send?phone=" + n + (text ? "&text=" + encodeURIComponent(text) : "")
    : "https://wa.me/" + n + (text ? "?text=" + encodeURIComponent(text) : "");
}
function toast(t, bad, act) {
  const el = $("toast"), box = el.firstElementChild;
  box.textContent = t; box.className = (bad ? "bad" : "") + (act ? " act" : "");
  // a toast can carry one button, e.g. "Back to where I was" after a lead moved (Jeinna, 25 Nov 2026)
  if (act) { const b = document.createElement("button"); b.type = "button"; b.textContent = act.label; b.addEventListener("click", () => { el.hidden = true; act.go(); }); box.appendChild(b); }
  el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, act ? 7000 : bad ? 6000 : 2600);
}

// a database row → the shape the original page works with
function fromRow(r) {
  return { id: r.id, name: r.name, status: r.status, phone: r.phone, email: r.email, source: r.source, interest: r.interest,
    about: r.about, lang: r.lang, fuDate: r.fu_date, created: +r.created || 0, ecb: +r.ecb || 0, mcb: +r.mcb || 0,
    ret: +r.ret || 0, na: r.na || 0, last: r.last_t ? { t: r.last_t, at: +r.last_at || 0, by: r.last_by || "" } : null,
    stAt: +r.st_at || 0, touch: +r.touch || 0,
    changedBy: r.changed_by || "", changedAt: +r.changed_at || 0, changedWhat: r.changed_what || "",
    fuAt: +r.fu_at || 0, fuState: r.fu_state || "", fuHasTime: !!r.fu_has_time };
}

/* ---------- stamps and locks ---------- */
function when(ms) {
  if (!ms) return "";
  const d = new Date(ms), o = { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };
  if (ilParts(ms).year !== ilParts(Date.now()).year) o.year = "numeric";
  return new Intl.DateTimeFormat(S.lang === "he" ? "he-IL" : "en-GB", o).format(d);
}
const WHAT_HE = { "Note": "הערה", "No answer": "לא ענה/תה" };
function whatText(w) {
  if (S.lang !== "he" || !w) return w || "";
  if (WHAT_HE[w]) return WHAT_HE[w];
  const m = /^Status → (.+?)( \((.+)\))?$/.exec(w);
  return m ? "סטטוס ← " + ((STM[m[1]] && STM[m[1]].he) || m[1]) + (m[3] ? " (" + m[3] + ")" : "") : w;
}
function stampText(l) { return l.changedBy ? "✎ " + l.changedBy + " · " + when(l.changedAt) + (l.changedWhat ? " · " + whatText(l.changedWhat) : "") : ""; }
function lockOf(id) {
  const k = S.locks.get(id);
  if (!k || new Date(k.expires).getTime() <= Date.now()) return null;
  if (S.me && k.by_email === S.me.email) return null;
  return k;
}
async function claim(id, renew) {
  const { data, error } = await sb.rpc("claim_lead", renew ? { p_id: id, p_renew: true } : { p_id: id });
  if (error) return { ok: true }; // never block work on a lock error: the server still checks on every press
  return data || { ok: true };
}
// One open lead per person, on all their devices (Jeinna, 25 Nov 2026): opening a lead on another phone or computer
// closes it here, with a message. Coming back to this device only checks; it never takes the lead back.
async function stillMine() {
  if (!S.open) return;
  const id = S.open, c = await claim(id, true);
  if (c.moved && S.open === id) {
    clearInterval(S.hb); closeLead();
    toast(L("הליד נסגר כאן כי פתחת ליד אחר במכשיר אחר. אפשר לעבוד על ליד אחד בכל פעם.", "This lead closed here because you opened another lead on another device. You can work on one lead at a time."), true);
  }
}
function keepLock() {
  clearInterval(S.hb); S.hb = setInterval(stillMine, 30000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.open) stillMine(); });
function release(id) { if (id) sb.rpc("release_lead", { p_id: id }).then(() => {}, () => {}); }

/* ---------- ranking (unchanged) ---------- */
// who did a change: a team member, or Claude / an automation working under someone's monday account
const NOT_PEOPLE = ["Claude", "Automation", "monday automation", "Flow Admin", ""];
function isPerson(by) { return NOT_PEOPLE.indexOf(String(by || "")) < 0; }
const CLAUDE_RE = /\(\d{1,2}\.\d{1,2}(\.\d{2,4})?, ?Claude/;
// "נשלחה אוטומטית" too: the WhatsApp automation writes it that way, and it isn't someone handling the lead (Jeinna, 21 Dec 2026)
const AUTO_TXT = /^(נשלחה? אוטומטית|הליד לחץ|הליד חזר|התעניינות קודמת|הליד ביקש בטופס)/;
function histWho(h, all) {
  const t = String(h.text || "");
  if (h.bot || h.by === "Flow Admin" || h.by === "monday automation" || AUTO_TXT.test(t)) return L("אוטומציה", "Automation");
  if (CLAUDE_RE.test(t)) return "Claude";
  if (h.kind === "status" && (all || []).some((n) => n.kind === "note" && CLAUDE_RE.test(String(n.text || "")) && n.by === h.by && Math.abs(+n.at - +h.at) < 180000)) return "Claude";
  return h.by || "";
}
// a lead that only asked for the free Field Guides sample, nobody has talked to yet
// (once someone works it, or it asks about a tour, it's a normal lead again)
function fgLead(l) {
  if (l.status && l.status !== "New Lead") return false;
  const i = String(l.interest || "").trim();
  return /field guides? sample/i.test(i) || (!i && /field guides? pop/i.test(String(l.source || "")));
}
// which section (and tab) a lead is in: 0 Call first, 1 In progress, 2 Old, 3 Done today, 4 Call later, 5 Field Guides, 6 Lost
function secFor(l, f) { return l.status === "Lost" ? 6 : l.status === "Future" ? 4 : f.fg && !f.done ? 5 : f.g; }
function facts(l) {
  /* Order: 1 asked us to call (Meta form in the past week, or the email button), 2 came back again, 3 new by date (past week, never contacted), 4 follow-up due. Old = New Lead for over two weeks. */
  const now = Date.now(), t0 = dayStart(), noteAt = (l.last && isPerson(l.last.by) && !AUTO_TXT.test(l.last.t || "") && l.last.at) || 0, W = 7 * 864e5; // a note by Claude or an automation isn't contact
  // a status change by a person handles the lead too, not only a note (Jeinna, 11 Nov 2026): it leaves
  // Call first and comes back only if the lead does something new. Claude and automations don't count.
  const stBy = /^Status/.test(l.changedWhat || "") && isPerson(l.changedBy) ? (l.changedAt || 0) : 0;
  const lastAt = Math.max(noteAt, l.stAt || 0, stBy);
  const f = { cbE: !!(l.ecb && l.ecb > lastAt), cbM: !!(l.mcb && l.mcb > lastAt && l.mcb > now - W),
    ret: !!(l.ret && l.ret > lastAt && l.ret > now - W),
    fresh: l.status === "New Lead" && (l.created || 0) > now - W,
    due: !!(l.fuDate && l.fuDate <= iso(new Date())),
    done: lastAt >= t0, open: OPEN.indexOf(l.status) >= 0, na: l.na || 0 };
  f.cb = f.cbE || f.cbM;
  f.tier = f.cb ? 1 : f.ret ? 2 : f.fresh ? 3 : 0;
  if (f.na >= 3) f.tier = 0;
  // Field Guides sample leads are never priority: they get their own tab at the end (Jeinna, 11 Dec 2026)
  f.fg = fgLead(l);
  if (l.status === "Lost") { f.done = f.due = false; f.tier = 0; } // Lost has its own tab, never "Done today" (Jeinna, 23 Dec 2026)
  if (f.fg) f.tier = 0;
  f.old = !f.tier && l.status === "New Lead" && (l.created || 0) < now - 14 * 864e5;
  f.score = f.tier ? (5 - f.tier) * 1000 + (f.cbE ? 500 : 0) - f.na * 10 : 0;
  f.top = f.open && !f.done && f.tier > 0;
  f.g = f.done ? 3 : f.top ? 0 : f.old ? 2 : 1;
  return f;
}

/* ---------- screens ---------- */
function word(k) { return k || ""; }
const PHONE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>';
function why(l, f) {
  if (f.tier === 1) return f.cbE ? L("לחץ/ה ״תחזרו אליי״ במייל", "Clicked Call me in the email") : L("ביקש/ה שנתקשר (טופס Meta)", "Asked for a call (Meta form)");
  if (f.tier === 2) return L("חזר/ה שוב", "Came back again");
  if (f.tier === 3) return (l.created || 0) >= dayStart() ? L("חדש מהיום", "New today") : L("חדש · ", "New · ") + ago(l.created);
  if (f.tier === 4) return L("לחזור היום", "Follow up today");
  if (f.old) return L("מחכה ", "Waiting ") + Math.round((Date.now() - l.created) / 864e5) + L(" ימים", " days");
  return "";
}
// Search by tour too, in either language: "tiger" also finds "הודו – טיגריסים", "ים המלח" also finds "Dead Sea".
const TOPICS = [
  ["dead sea", "ים המלח", "יום המלח"], ["tiger", "טיגריס"], ["snow leopard", "נמר השלג", "ladakh", "לדאק"], // "יום המלח": the old Meta form's spelling
  ["pelican", "שקנא", "kerkini", "קרקיני", "greece", "יוון"], ["iceland", "איסלנד"], ["japan", "יפן"],
  ["bear", "דוב", "slovenia", "סלובניה"], ["lynx", "שונר", "spain", "ספרד"],
  ["pallas", "manul", "מנול", "mongolia", "מונגוליה"], ["monal", "מונאל", "himalaya", "הימלאיה"],
  ["vulture", "eagle", "נשר", "עיט"], ["field guide", "מדריכי שטח"], ["arava", "ערבה"], ["2027", "not decided", "עוד לא נבחר"],
];
function searchTerms(q) {
  const alts = [q];
  if (q.length >= 3) TOPICS.forEach((g) => { if (g.some((a) => a.indexOf(q) >= 0 || q.indexOf(a) >= 0)) alts.push(...g); });
  return alts;
}
function rows() {
  const q = S.q.trim().toLowerCase(), out = [], alts = q ? searchTerms(q) : null;
  S.leads.forEach((l) => {
    if (l.status === "Won") return;
    if (S.who && !(S.whoIds && S.whoIds.has(l.id))) return; // Jeinna's person filter
    const hay = q ? [l.name, l.phone, l.email, l.interest, l.about, l.source].join(" ").toLowerCase() : "";
    const show = q ? alts.some((a) => hay.indexOf(a) >= 0) : true;
    if (show) { l._f = facts(l); l._t = secFor(l, l._f); out.push(l); }
  });
  out.sort((a, b) => a._f.g - b._f.g || b._f.score - a._f.score || (b.created || 0) - (a.created || 0));
  return out;
}
/* ---------- Lost tab (Jeinna, 23 Dec 2026): who marked the lead Lost, when and why, from its history ---------- */
S.lost = new Map();
function lostRow(h) {
  const m = /→\s*Lost\s*(?:\((.+)\))?\s*$/.exec(h.text || ""); if (!m) return;
  const was = S.lost.get(h.lead_id), at = +h.at || 0;
  // the same change can be there twice (from this app and from monday's log): keep the reason
  if (was && was.at > at) { if (!was.why && m[1] && was.at - at < 3e5) was.why = m[1]; return; }
  S.lost.set(h.lead_id, { at, by: h.by || "", why: m[1] || (was && at - was.at < 3e5 ? was.why : "") });
}
async function loadLost() {
  const { data } = await sb.from("lead_updates").select("lead_id,text,by,at").eq("kind", "status").like("text", "%→ Lost%").order("at", { ascending: false }).limit(1000);
  if (Array.isArray(data)) { data.forEach(lostRow); draw(); }
}
function lostAt(l) { return (S.lost.get(l.id) || {}).at || l.changedAt || l.created || 0; }
function lostWhyText(l) { const w = (S.lost.get(l.id) || {}).why, r = w && LOST.find((x) => x[0] === w); return r ? L(r[1] || r[0], r[0]) : w || ""; }
function rowHtml(l, callRow) {
  const f = l._f, s = f.old ? { c: "na" } : (STM[l.status] || { c: "future" }), e = tel(l.phone), w = why(l, f);
  const k = lockOf(l.id);
  const line = k ? "🔒 " + k.by_name + L(" עובד/ת על הליד", " is working on this lead") : callRow ? "📞 " + callShort(l.fuAt, l.fuHasTime) + (callLate(l) ? L(" · עבר הזמן", " · overdue") : "") : l.status === "Lost" ? [lostWhyText(l), l.interest].filter(Boolean).join(" · ") : S.q.trim() && l.interest ? l.interest : f.done ? L("טופל היום", "Done today") : (w || l.interest || l.source || "");
  const lo = l.status === "Lost" && S.lost.get(l.id), st = lo ? "✎ " + lo.by + " · " + when(lo.at) : stampText(l);
  const cls = callRow ? (callLate(l) ? " callrow late" : iso(l.fuAt) === iso(Date.now()) ? " callrow today" : " callrow") : "";
  return '<div class="row' + cls + (f.top && w && !k && !callRow ? " hot" : "") + (f.done ? " done" : "") + (k ? " locked" : "") + '" data-id="' + esc(l.id) + '">' +
    '<button type="button" class="open" data-act="open"><span class="av st-' + s.c + '">' + esc((l.name || "?").trim().charAt(0).toUpperCase()) + '</span>' +
    '<span class="txt"><b>' + esc(l.name) + (intl(l) ? ' <i class="intl-tag">🌍 ' + esc(intl(l).country || intl(l).code) + '</i>' : "") + '</b><small>' + esc(line) + '</small>' + (st ? '<small class="stamp">' + esc(st) + '</small>' : "") + '</span></button>' +
    (e && !k ? '<a class="ring" data-act="call" data-tap="call" href="tel:' + esc(e) + '" aria-label="' + L("להתקשר", "Call") + '">' + PHONE + '</a>' : '<span class="ring off" aria-hidden="true">' + PHONE + '</span>') + '</div>';
}
function render() {
  $("app").dir = S.lang === "he" ? "rtl" : "ltr";
  document.documentElement.lang = S.lang;
  $("lang").textContent = S.lang === "he" ? "EN" : "עב";
  $("ttl").textContent = L("MWP לידים", "MWP Leads");
  $("repLbl").textContent = L("דוח", "Report");
  $("q").placeholder = L("חיפוש: שם, טלפון או מסע", "Search: name, phone or tour");
  $("signout").textContent = L("יציאה", "Sign out");
  $("whoName").textContent = S.me ? S.me.name : (S.user ? S.user.email : "");
  renderSignin();
  // an open lead stays open even if it leaves the list (e.g. Won / Lost); it closes on Back
  if (!S.dbReady && !S.leads.size) return;
  let r = rows(); const list = $("list"), searching = !!S.q.trim();
  // the Follow-ups tab shows the scheduled follow-up calls (Focus lists were removed, Jeinna, 16 Nov 2026)
  const callsMode = !searching && S.inFocus === "__calls";
  $("focusHead").hidden = !callsMode;
  $("later").hidden = true; // Call later is its own section (and tab) at the end of the list
  // one long list with every section, as before; the tabs are shortcuts that jump to a section
  const names = TABS(), all = [0, 0, 0, 0, 0, 0, 0];
  r.forEach((l) => { all[l._t]++; });
  $("tabwrap").hidden = searching || !S.leads.size;
  if (!searching) {
    const nCalls = r.filter(isCall).length, lateCalls = r.filter((l) => isCall(l) && callLate(l)).length;
    // Follow-ups sits right after Call later (Jeinna, 10 Nov 2026)
    const ct = '<button type="button" role="tab" class="tab calls' + (callsMode ? " on" : "") + (lateCalls ? " late" : "") + '" aria-selected="' + callsMode + '" data-calls="1">' + L("פולואפים", "Follow-ups") + ' <span>' + nCalls + '</span></button>';
    const th = ORDER.map((i) => [names[i], i]).map(([name, i]) => { const on = !callsMode && S.tab === i; return '<button type="button" role="tab" class="tab' + (i === 0 ? " hot" : "") + (on ? " on" : "") + '" aria-selected="' + on + '" data-tab="' + i + '">' + esc(name) + ' <span>' + all[i] + '</span></button>' + (i === 4 ? ct : ""); }).join("");
    if ($("tabs").innerHTML !== th) { $("tabs").innerHTML = th; tabArrows(); }
  }
  if (callsMode) {
    r = r.filter(isCall).sort((a, b) => a.fuAt - b.fuAt);
    const head = $("focusHead"); head.hidden = false;
    const h = '<div class="fh-t">' + L("פולואפים", "Follow-ups") + ' <span>' + r.length + '</span></div>';
    if (head.innerHTML !== h) head.innerHTML = h;
    list.innerHTML = r.length ? r.map((l) => rowHtml(l, true)).join("") : '<div class="empty">' + L("אין כרגע פולואפים. קובעים שיחת המשך מתוך ליד.", "No follow-ups yet. Schedule a follow-up call from inside a lead.") + '</div>';
    render.h = ""; return;
  }
  const cnt = [0, 0, 0, 0, 0, 0, 0];
  r.forEach((l) => { cnt[l._t]++; });
  if (!r.length) {
    list.innerHTML = '<div class="empty">' + (S.leads.size ? L("אין כאן אף אחד.", "Nobody here.") : (S.syncing ? L("מביאים את הלידים…", "Getting your leads…") : L("אין עדיין לידים.", "No leads yet."))) + '</div>';
    render.h = ""; return;
  }
  let html = "", g0 = -1;
  r.sort((a, b) => ORDER.indexOf(a._t) - ORDER.indexOf(b._t) || (a._t === 6 ? lostAt(b) - lostAt(a) : 0)); // Lost: newest first
  r.forEach((l) => {
    // with the tabs on top, a section starts with a thin line (its name is read out, not shown twice)
    if (l._t !== g0) {
      html += searching
        ? '<div class="sec' + (l._t === 0 ? " hot" : "") + '" id="sec-' + l._t + '">' + names[l._t] + ' <span>' + cnt[l._t] + '</span></div>' // search: no tabs, so the names show
        : '<div class="sec divider' + (g0 === -1 ? " first" : "") + '" id="sec-' + l._t + '" role="heading" aria-level="3"><span class="sr">' + names[l._t] + ' ' + cnt[l._t] + '</span></div>';
      g0 = l._t;
    }
    html += rowHtml(l);
  });
  if (render.h !== html) { list.innerHTML = html; render.h = html; }
}
async function openLead(id) {
  if (S.ownKey === false) { showKeyGuide(false); return; } // no own monday key yet: the guide, not the lead
  const l = S.leads.get(id); if (!l) return;
  const k = lockOf(id);
  if (k) { toast(k.by_name + L(" עובד/ת על הליד הזה עכשיו", " is working on this lead right now"), true); return; }
  const c = await claim(id);
  if (!c.ok) { toast((c.by || "") + L(" עובד/ת על הליד הזה עכשיו", " is working on this lead right now"), true); return; }
  S.open = id; S.hist = []; S.openCopy = l; S.tplLang = null;
  try { localStorage.setItem("mwpl.open", id); } catch (_) {} // a refresh opens it again; only Close forgets it
  // where the list was and which section the lead was in, to come back to the same place on Close
  S.listY = window.scrollY; S.openSec = secOf(id);
  // renew every minute; once this person opens another lead (here or on another device) this one stops renewing
  keepLock();
  loadHist(id);
  renderLead(id, true);
}
// draws the open lead; after a press it redraws in place (the lead stays open until Back)
function renderLead(id, fresh) {
  const l = S.leads.get(id) || S.openCopy; if (!l) return;
  const keep = fresh ? 0 : $("lead").scrollTop;
  // A redraw (after Call, WhatsApp, Copy number, coming back to the tab, a scheduled call…) keeps the note being
  // written, with the cursor where it was: Emilia, 9 Dec 2026, the note was wiped and "No answer" then saved without it.
  const ob = fresh ? null : $("noteBox");
  const typed = ob ? ob.value : "", hadFocus = !!ob && document.activeElement === ob, sel = ob ? [ob.selectionStart, ob.selectionEnd] : null;
  const f = facts(l), e = tel(l.phone), w = why(l, f);
  const btns = ["New Lead", "In conversation", "Qualified", "Offer sent", "Committed", "Won", "Future", "Lost"].map((k) =>
    '<button type="button" class="big st-' + STM[k].c + (l.status === k ? " cur" : "") + '" data-st="' + k + '">' + esc(word(k)) + '</button>').join("");
  $("leadBody").innerHTML =
    '<button type="button" class="back" data-act="back" aria-label="' + L("סגירת הליד", "Close the lead") + '">✕ ' + L("סגירה", "Close") + '</button>' +
    '<h2 class="name">' + esc(l.name) + '</h2>' +
    (intl(l) ? '<div class="intl-ban">🌍 <b>' + L("ליד בינלאומי", "International lead") + '</b><span>' + (intl(l).country ? L("מספר מ", "Phone number from ") + esc(intl(l).country) + ' ' : L("מספר מחו״ל ", "Number from abroad ")) + '<span dir="ltr">(' + esc(intl(l).code) + ')</span></span></div>' : "") +
    (l.interest ? '<div class="about">' + esc(l.interest) + '</div>' : "") +
    (w ? '<div class="flag">' + esc(w) + '</div>' : "") +
    pendBox(id) +
    (e ? '<a class="giant" data-tap="call" href="tel:' + esc(e) + '">' + PHONE + '<span>' + L("להתקשר", "Call") + '<small>' + esc(telShow(e)) + '</small></span></a>' : '<div class="giant off">' + L("אין מספר טלפון", "No phone number") + '</div>') +
    (e ? '<div class="two"><a class="soft" data-tap="whatsapp" target="_blank" rel="noopener" href="' + esc(waLink(e)) + '">WhatsApp</a><button type="button" class="soft" data-act="copy" data-tap="copy" data-v="' + esc(telShow(e)) + '">' + L("העתקת מספר", "Copy number") + '</button></div>' : "") +
    callBlock(l) +
    (l.changedBy ? '<div class="stampbig">' + esc(stampText(l)) + '</div>' : "") +
    (l.last && l.last.t ? '<div class="lastn">' + esc(l.last.t) + '<small>' + esc(l.last.by || "") + ' · ' + esc(when(l.last.at)) + '</small></div>' : "") +
    '<textarea id="noteBox" dir="auto" placeholder="' + L("לכתוב הערה (לא חובה)", "Write a note (optional)") + '"></textarea>' +
    '<button type="button" class="dark" data-act="noteonly">' + L("לשמור רק את ההערה", "Save the note only") + '</button>' +
    '<div class="q">' + L("מה קרה?", "What happened?") + '</div>' +
    '<div class="two" id="answers"><button type="button" class="big wide st-na" data-na="1">' + L("לא ענה/תה", "No answer") + '</button>' + btns + '</div>' +
    '<div id="lostWhy" hidden><div class="q">Lost reason</div><div class="two" style="margin-top:10px">' + LOST.map((r) => '<button type="button" class="soft" data-lost="' + r[0] + '">' + r[0] + '</button>').join('') + '</div>' +
      '<div id="lostGate" class="msg bad" hidden><b>' + L("אף אחד עוד לא התקשר לליד הזה.", "Nobody has called this lead yet.") + '</b> ' + L("למה לא רלוונטי? כותבים הערה למעלה ואז בוחרים סיבה.", "Why Lost? Write a note above, then pick the reason.") + '</div></div>' +
    '<div class="q">' + L("היסטוריה", "History") + '</div><div id="hist" class="hist"></div>' +
    '<div class="leadfoot"><a class="mon" target="_blank" rel="noopener" href="https://matanwildphotography.monday.com/boards/' + BOARD + '/pulses/' + esc(l.id) + '">' + L("פתיחה ב-monday", "Open in monday") + '</a>' +
    (S.me && S.me.can_delete ? '<button type="button" class="trash" data-act="delete" aria-label="' + L("מחיקת הליד", "Delete this lead") + '" title="' + L("מחיקת הליד", "Delete this lead") + '">' + TRASH + '</button>' : '') + '</div>'; // only Matan and Jeinna can delete
  $("lead").hidden = false; $("lead").scrollTop = keep; $("home").hidden = true;
  const nb = $("noteBox");
  if (typed) {
    nb.value = typed;
    if (hadFocus) { nb.focus({ preventScroll: true }); try { nb.setSelectionRange(sel[0], sel[1]); } catch (_) {} }
  } else {
    try { const dr = localStorage.getItem("mwpl.draft." + id); if (dr) nb.value = dr; } catch (_) {}
  }
  renderHist();
}
function closeLead() {
  const id = S.open;
  if (S.pend && S.pend.id === id) { toast(L("לא נרשם מה קרה בשיחה.", "You didn't log how the call went."), true); clearPend(id); } S.open = null; S.openCopy = null; clearInterval(S.hb); release(id);
  try { localStorage.removeItem("mwpl.open"); } catch (_) {}
  $("lead").hidden = true;
  if (!$("report").hidden) { renderReport(); return; } // opened from the report: back to it
  $("home").hidden = !S.user;
  render();
  window.scrollTo(0, S.listY || 0); // back exactly where you were
  // if what you did moved the lead, say where it went
  // if what you did moved the lead, take you to where it is now (lit up for a moment), with a button back to where
  // you were in the list; a lead that left the list (Won, Lost) can be opened again (Jeinna, 25 Nov 2026)
  const before = S.openSec, after = id ? secOf(id) : null, l = id && S.leads.get(id);
  if (l && before !== after) {
    const name = l.name || "", back = S.listY || 0;
    // marked Lost: say so, but stay where you are in the list (the Lost tab is at the very end)
    if (after === 6) toast(name + L(" עבר/ה ל״", " moved to \u201c") + secName(6) + L("״", "\u201d"), false, { label: L("לפתוח שוב", "Open again"), go: () => openLead(id) });
    else if (after === null) toast(name + L(" יצא/ה מהרשימה (", " left the list (") + (STM[l.status] ? L(STM[l.status].he, l.status) : l.status) + ")", false, { label: L("לפתוח שוב", "Open again"), go: () => openLead(id) });
    else {
      requestAnimationFrame(() => {
        const row = document.querySelector('#list .row[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
        if (!row) return;
        const top = row.getBoundingClientRect().top + window.scrollY - $("tabwrap").offsetHeight - window.innerHeight / 3;
        window.scrollTo(0, Math.max(0, top));
        row.classList.add("moved"); setTimeout(() => row.classList.remove("moved"), 2600);
      });
      toast(name + L(" עבר/ה ל״", " moved to \u201c") + secName(after) + L("״", "\u201d"), false, { label: L("חזרה למקום שלי", "Back to where I was"), go: () => window.scrollTo(0, back) });
    }
  }
}
// which list section a lead is in right now (null: not listed, e.g. Won)
function secOf(id) {
  const l = S.leads.get(id);
  if (!l || l.status === "Won") return null;
  return secFor(l, facts(l));
}
function TABS() { return [L("להתקשר קודם", "Call first"), L("בתהליך", "In progress"), L("ישנים, עוד לא חזרנו אליהם", "Old, never called"), L("טופלו היום", "Done today"), L("לחזור אליהם אחר כך", "Call later"), L("דוגמית מדריכי שטח", "Field Guides"), L("לא רלוונטי", "Lost")]; }
function secName(g) { return TABS()[g]; }
// the order of the tabs and the sections: Old, never called comes last (Jeinna, 10 Nov 2026)
const ORDER = [0, 1, 4, 3, 2, 5, 6]; // Call first, In progress, Call later, (Follow-ups), Done today, Old never called, Field Guides, Lost
async function loadHist(id) {
  const { data } = await sb.from("lead_updates").select("*").eq("lead_id", id).order("at", { ascending: false }).limit(40);
  if (S.open !== id) return;
  S.hist = data || []; renderHist();
}
function renderHist() {
  const el = $("hist"); if (!el) return;
  if (!S.hist.length) { el.innerHTML = '<div class="hi muted">' + L("אין עדיין היסטוריה.", "No history yet.") + '</div>'; return; }
  el.innerHTML = S.hist.map((h) => '<div class="hi' + (h.bot ? " bot" : "") + '"><div class="ht">' +
    (h.kind === "status" ? '<b>' + L("סטטוס: ", "Status: ") + esc(h.text) + '</b>' : h.kind === "tap" ? '<b>📲 ' + esc(repWhat(h)) + '</b>' : h.kind === "call" ? '<b>📞 ' + (h.text === "done" ? L("השיחה התקיימה", "Call done") : L("שיחה נקבעה: ", "Call scheduled: ") + esc(h.text)) + '</b>' : esc(h.text)) +
    '</div><small>' + esc(histWho(h, S.hist)) + ' · ' + esc(when(+h.at)) + (h.source === "app" ? L(" · מהכלי", " · from this app") : L(" · ב-monday", " · in monday")) + '</small></div>').join("");
}

/* ---------- the Follow-ups tab (S.inFocus = "__calls") ---------- */
function enterFocus(id) {
  S.inFocus = id; try { id ? localStorage.setItem("mwpl.focus", id) : localStorage.removeItem("mwpl.focus"); } catch (_) {}
  render(); window.scrollTo(0, 0);
}
/* ---------- follow-up calls: schedule, invite, done ---------- */
// Client message templates (approved, Jeinna 21 Dec 2026). Placeholders: {first} {name} {sender} {when} {about}
const TPL = {
  wa: {
    en: "Hi {first},\nIt's {sender} from MW Photo Tours. As we agreed, let's talk by phone on {when}{about}.\nIf another time works better, just reply here and we'll find one.\nSpeak soon,\n{sender}",
    he: "היי {first},\nכאן {sender} מ-MW Photo Tours. כמו שסיכמנו, נדבר בטלפון ב{when}{about}.\nאם זמן אחר נוח יותר, אפשר לכתוב לי כאן ונמצא זמן.\nנדבר,\n{sender}",
  },
  subject: { en: "Our call on {when}", he: "השיחה שלנו ב{when}" },
  mailIntro: { en: "Thanks for your interest{about}. As we agreed, I'll call you on:", he: "תודה על ההתעניינות{about}. כמו שסיכמנו, אתקשר בזמן הזה:" },
  mailAfter: { en: "If that time no longer works, just reply to this email and we'll find another.", he: "אם הזמן הזה כבר לא מתאים, אפשר פשוט להשיב למייל הזה ונמצא זמן אחר." },
  mailBtn: { en: "Add to my calendar", he: "להוסיף ליומן שלי" },
  hi: { en: "Hi {first},", he: "היי {first}," },
  bye: { en: "Speak soon,", he: "נדבר," },
  aboutWa: { en: " about {interest}", he: " על {interest}" },
  aboutMail: { en: " in {interest}", he: " ב{interestHe}" },
  calTitle: { en: "MW Photo Tours · call with {name}", he: "MW Photo Tours · שיחה עם {name}" },
  calTitleClient: { en: "Call with MW Photo Tours", he: "שיחה עם MW Photo Tours" },
};
const SENDER_HE = { Matan: "מתן", Emilia: "אמיליה", Jeinna: "ג׳ינה", Lital: "ליטל" };
const VAGUE_INTEREST = /not decided|not sure|עוד לא|field guides|newsletter/i;
function callWhen(ms, lang) {
  const d = new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { timeZone: "Asia/Jerusalem", weekday: "long", day: "numeric", month: "long" }).format(new Date(ms));
  const t = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
  return lang === "he" ? d + ", בשעה " + t + " (שעון ישראל)" : d + " at " + t + " (Israel time)";
}
function callShort(ms, hasTime) {
  if (hasTime === false) return new Intl.DateTimeFormat(S.lang === "he" ? "he-IL" : "en-GB", { timeZone: "Asia/Jerusalem", weekday: "short", day: "numeric", month: "short" }).format(new Date(ms)) + L(" · אין שעה", " · no time set");
  return new Intl.DateTimeFormat(S.lang === "he" ? "he-IL" : "en-GB", { timeZone: "Asia/Jerusalem", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
}
// a date with no time is late only after that day ends (Israel time)
function callLate(l) { return l.fuHasTime ? l.fuAt < Date.now() : l.fuAt + 864e5 < Date.now(); }
function tplVars(l, lang) {
  const first = String(l.name || "").trim().split(/\s+/)[0] || "";
  const me = (S.me && S.me.name) || "";
  const interest = l.interest && !VAGUE_INTEREST.test(l.interest) ? l.interest : "";
  // Hebrew "ב" joins a Hebrew word directly ("בטיגריסים") and takes a hyphen before English ("ב-Snow leopards")
  const interestHe = interest ? (/^[\u0590-\u05FF]/.test(interest) ? interest : "-" + interest) : "";
  return { first, name: l.name || "", sender: lang === "he" ? (SENDER_HE[me] || me) : me, when: callWhen(l.fuAt, lang), interest, interestHe };
}
function fill(t, v) { return t.replace(/\{(\w+)\}/g, (_, k) => (v[k] == null ? "" : v[k])); }
function waText(l, lang) { const v = tplVars(l, lang); v.about = v.interest ? fill(TPL.aboutWa[lang], v) : ""; return fill(TPL.wa[lang], v); }
function gcalDates(ms) { const f = (x) => new Date(x).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); return f(ms) + "/" + f(ms + 30 * 60000); }
function gcalLink(l, lang, forClient) {
  const v = tplVars(l, lang), p = new URLSearchParams();
  p.set("action", "TEMPLATE");
  p.set("text", fill(forClient ? TPL.calTitleClient[lang] : TPL.calTitle[lang], v));
  p.set("dates", gcalDates(l.fuAt));
  p.set("ctz", "Asia/Jerusalem");
  if (!forClient) {
    p.set("details", [l.phone ? "Phone: " + l.phone : "", l.interest ? "Interested in: " + l.interest : "", "MWP Leads: https://leads.mw.photography/"].filter(Boolean).join("\n"));
    if (l.email && /@/.test(l.email)) p.set("add", l.email);
  }
  return "https://calendar.google.com/calendar/render?" + p.toString();
}
function mailSubject(l, lang) { return fill(TPL.subject[lang], tplVars(l, lang)); }
function mailHtml(l, lang) {
  const v = tplVars(l, lang), he = lang === "he", dir = he ? "rtl" : "ltr", al = he ? "right" : "left";
  v.about = v.interest ? fill(TPL.aboutMail[lang], v) : "";
  const e = (x) => esc(x);
  return '<div dir="' + dir + '" style="font-family:Arial,Helvetica,sans-serif;background:#EEEBE4;padding:20px 10px;text-align:' + al + '">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FEFBF1;border-radius:14px;color:#12313A">' +
    '<tr><td style="padding:16px 24px;border-bottom:1px solid #E2DCCF;font-size:16px;letter-spacing:.04em" dir="ltr">MW Photo Tours</td></tr>' +
    '<tr><td style="padding:22px 24px 6px;font-size:16px;line-height:1.6">' + e(fill(TPL.hi[lang], v)) + '<br><br>' + e(fill(TPL.mailIntro[lang], v)) + '</td></tr>' +
    '<tr><td style="padding:10px 24px"><div style="background:#12313A;color:#FEFBF1;border-radius:12px;padding:16px 18px;font-size:18px;font-weight:bold">' + e(callWhen(l.fuAt, lang)) + '</div></td></tr>' +
    '<tr><td style="padding:8px 24px 4px;font-size:15px;line-height:1.6">' + e(TPL.mailAfter[lang]) + '</td></tr>' +
    '<tr><td style="padding:12px 24px"><a href="' + e(gcalLink(l, lang, true)) + '" style="display:inline-block;background:#E4AA7C;color:#12313A;text-decoration:none;font-weight:bold;padding:10px 18px;border-radius:8px">' + e(TPL.mailBtn[lang]) + '</a></td></tr>' +
    '<tr><td style="padding:14px 24px 22px;font-size:15px;line-height:1.6">' + e(TPL.bye[lang]) + '<br>' + e(v.sender) + '<br><span style="color:#3C535E">MW Photo Tours · <a href="https://mw-phototours.com/" style="color:#24525B">mw-phototours.com</a></span></td></tr>' +
    '</table></div>';
}
function mailPlain(l, lang) {
  const v = tplVars(l, lang); v.about = v.interest ? fill(TPL.aboutMail[lang], v) : "";
  return [fill(TPL.hi[lang], v), "", fill(TPL.mailIntro[lang], v), callWhen(l.fuAt, lang), "", TPL.mailAfter[lang], "", TPL.mailBtn[lang] + ": " + gcalLink(l, lang, true), "", TPL.bye[lang], v.sender, "MW Photo Tours · mw-phototours.com"].join("\n");
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast(L("הועתק", "Copied")); } catch (_) { toast(L("ההעתקה לא עבדה", "Couldn't copy"), true); } }
async function copyHtml(html, plain) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) })]);
    toast(L("המייל הועתק. מדביקים בגוף המייל ב-Gmail.", "Email copied. Paste it into the body of a Gmail message."));
  } catch (_) {
    const d = document.createElement("div"); d.contentEditable = "true"; d.innerHTML = html; d.style.cssText = "position:absolute;left:-9999px"; document.body.appendChild(d);
    const r = document.createRange(); r.selectNodeContents(d); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    const ok = document.execCommand("copy"); sel.removeAllRanges(); d.remove();
    toast(ok ? L("המייל הועתק", "Email copied") : L("ההעתקה לא עבדה", "Couldn't copy"), !ok);
  }
}
function leadLang(l) { return S.tplLang || (/hebrew/i.test(l.lang || "") || /[\u0590-\u05FF]/.test(l.name || "") ? "he" : "en"); }
function callBlock(l) {
  if (!isCall(l)) return '<button type="button" class="soft schedule" data-act="schedule">📅 ' + L("לקבוע שיחת המשך", "Schedule a follow-up call") + '</button>';
  const lang = leadLang(l), late = callLate(l), today = iso(l.fuAt) === iso(Date.now());
  if (!l.fuHasTime) {
    // monday has a follow-up date but no time: show it as it is, and offer to set the time
    const d = new Intl.DateTimeFormat(S.lang === "he" ? "he-IL" : "en-GB", { timeZone: "Asia/Jerusalem", weekday: "short", day: "numeric", month: "short" }).format(new Date(l.fuAt));
    return '<div class="callcard' + (late ? " late" : today ? " today" : "") + '">' +
      '<div class="cc-top"><div><div class="cc-when">' + esc(d) + '</div><div class="cc-sub">' + (late ? L("עבר הזמן · ", "Overdue · ") : today ? L("היום · ", "Today · ") : "") + L("פולואפ ב-monday · אין שעה", "Follow-up in monday · no time set") + (l.fuState ? " · " + esc(l.fuState) : "") + '</div></div></div>' +
      '<div class="cc-note">' + L("כדי לשלוח הזמנה ללקוח/ה צריך שעה.", "To invite the client, set a time first.") + '</div>' +
      '<div class="cc-foot"><button type="button" class="cc-link" data-act="schedule">' + L("לקבוע שעה", "Set the time") + '</button>' +
      '<button type="button" class="cc-done" data-act="calldone">✓ ' + L("השיחה התקיימה", "Call done") + '</button></div></div>';
  }
  const hasMail = l.email && /@/.test(l.email), wa = tel(l.phone);
  const day = new Intl.DateTimeFormat(S.lang === "he" ? "he-IL" : "en-GB", { timeZone: "Asia/Jerusalem", weekday: "short", day: "numeric", month: "short" }).format(new Date(l.fuAt));
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" }).format(new Date(l.fuAt));
  const ICAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>';
  const IWA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21l1.7-4.6A8.5 8.5 0 1 1 8 19.5L3 21z"/></svg>';
  const ICP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>';
  return '<div class="callcard' + (late ? " late" : today ? " today" : "") + '">' +
    '<div class="cc-top"><div><div class="cc-when">' + esc(day) + ' · ' + esc(hm) + '</div>' +
      '<div class="cc-sub">' + (late ? L("עבר הזמן · ", "Overdue · ") : today ? L("היום · ", "Today · ") : "") + L("שיחת המשך · שעון ישראל", "Follow-up call · Israel time") + '</div></div>' +
      '<div class="seg" role="group" aria-label="' + L("שפת ההודעות", "Message language") + '"><button type="button" class="' + (lang === "en" ? "on" : "") + '" data-tpl="en">EN</button><button type="button" class="' + (lang === "he" ? "on" : "") + '" data-tpl="he">עב</button></div></div>' +
    '<div class="cc-h">' + L("להזמין את הלקוח/ה", "Invite the client") + '</div>' +
    '<div class="cc-main">' +
      '<a class="cc-btn" target="_blank" rel="noopener" href="' + esc(gcalLink(l, lang, false)) + '">' + ICAL + '<span>' + (hasMail ? L("הזמנה ביומן", "Calendar invite") : L("להוסיף ליומן", "Add to calendar")) + '</span></a>' +
      (wa ? '<a class="cc-btn" data-tap="whatsapp" target="_blank" rel="noopener" href="' + esc(waLink(wa, waText(l, lang))) + '">' + IWA + '<span>WhatsApp</span></a>' : '') +
    '</div>' +
    (hasMail ? '' : '<div class="cc-note">' + L("אין מייל לליד הזה, אז ההזמנה ביומן נשמרת רק אצלך.", "No email for this lead, so the calendar event is only for you.") + '</div>') +
    '<button type="button" class="cc-prev" data-act="preview">' + ICP + L("תצוגה מקדימה והעתקה של ההודעות", "Preview and copy the messages") + '</button>' +
    '<div class="cc-foot"><button type="button" class="cc-link" data-act="schedule">' + L("לשנות מועד", "Reschedule") + '</button>' +
      '<button type="button" class="cc-done" data-act="calldone">✓ ' + L("השיחה התקיימה", "Call done") + '</button></div>' +
    '</div>';
}
// preview: the exact WhatsApp message and email, with copy buttons, in English or Hebrew
function previewDialog() {
  const l = S.leads.get(S.open) || S.openCopy; if (!l) return;
  const lang = leadLang(l), wa = tel(l.phone);
  $("pvTtl").textContent = L("ההודעות ל", "Messages for ") + (l.name || "");
  $("pvLang").innerHTML = '<button type="button" class="' + (lang === "en" ? "on" : "") + '" data-pv="en">English</button><button type="button" class="' + (lang === "he" ? "on" : "") + '" data-pv="he">עברית</button>';
  $("pvWaH").textContent = "WhatsApp";
  $("pvWa").textContent = waText(l, lang); $("pvWa").dir = lang === "he" ? "rtl" : "ltr";
  $("pvWaBtns").innerHTML = '<button type="button" class="soft" data-act="copywa">' + L("העתקה", "Copy") + '</button>' +
    (wa ? '<a class="soft" data-tap="whatsapp" target="_blank" rel="noopener" href="' + esc(waLink(wa, waText(l, lang))) + '">' + L("פתיחה בוואטסאפ", "Open in WhatsApp") + '</a>' : '');
  $("pvMailH").textContent = L("מייל", "Email");
  $("pvSubj").textContent = L("נושא: ", "Subject: ") + mailSubject(l, lang);
  $("pvMail").innerHTML = mailHtml(l, lang);
  $("pvMailBtns").innerHTML = '<button type="button" class="soft" data-act="copysubj">' + L("העתקת הנושא", "Copy subject") + '</button><button type="button" class="soft" data-act="copymail">' + L("העתקת המייל", "Copy email") + '</button>';
  $("pvTip").textContent = L("מדביקים את המייל בגוף הודעה חדשה ב-Gmail.", "Paste the email into the body of a new Gmail message.");
  $("pvClose").textContent = L("סגירה", "Close");
  $("prevDlg").hidden = false;
}
$("prevDlg").addEventListener("click", (ev) => {
  if (ev.target.id === "prevDlg" || ev.target.id === "pvClose") { $("prevDlg").hidden = true; return; }
  const pv = ev.target.closest("[data-pv]"); if (pv) { S.tplLang = pv.dataset.pv; previewDialog(); renderLead(S.open, false); return; }
  const t = ev.target.closest("[data-act]"); if (!t) return;
  const l = S.leads.get(S.open) || S.openCopy; if (!l) return; const lang = leadLang(l);
  if (t.dataset.act === "copywa") copyText(waText(l, lang));
  if (t.dataset.act === "copysubj") copyText(mailSubject(l, lang));
  if (t.dataset.act === "copymail") copyHtml(mailHtml(l, lang), mailPlain(l, lang));
});
function scheduleDialog() {
  const l = S.leads.get(S.open) || S.openCopy; if (!l) return;
  const now = new Date(Date.now() + 864e5), d = isCall(l) && callLate(l) === false ? new Date(l.fuAt + (l.fuHasTime ? 0 : 3600000)) : now;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const g = (t) => (parts.find((x) => x.type === t) || {}).value;
  $("cdTtl").textContent = L("שיחה עם ", "Call with ") + (l.name || "");
  $("cdSub").textContent = L("שעון ישראל. נשמר ב-monday בעמודות Follow Up Date ו-Follow Up.", "Israel time. Saved in monday's Follow Up Date and Follow Up columns.");
  $("cdDate").value = g("year") + "-" + g("month") + "-" + g("day");
  $("cdTime").value = isCall(l) && l.fuHasTime ? g("hour") + ":" + g("minute") : "10:00";
  $("cdNote").value = ""; $("cdNote").placeholder = L("הערה (לא חובה)", "Note (optional)");
  $("cdSave").textContent = L("שמירה", "Save"); $("cdNo").textContent = L("ביטול", "Cancel"); $("cdMsg").hidden = true;
  $("callDlg").hidden = false;
}
$("cdNo").addEventListener("click", () => { $("callDlg").hidden = true; });
$("cdSave").addEventListener("click", async () => {
  const id = S.open, l = S.leads.get(id) || S.openCopy, m = $("cdMsg"); if (!l) return;
  const date = $("cdDate").value, time = $("cdTime").value;
  if (!date || !time) { m.hidden = false; m.textContent = L("צריך תאריך ושעה.", "Pick a date and a time."); return; }
  $("cdSave").disabled = true;
  try {
    const j = await fn("act", { id, schedule: { date, time, note: $("cdNote").value } });
    const nl = fromRow(Object.assign(toRow(l), j.fields || {})); S.openCopy = nl; patch(id, nl); clearPend(id);
    $("callDlg").hidden = true; toast(L("השיחה נקבעה", "Call scheduled")); renderLead(id, false); loadHist(id);
  } catch (e) { m.hidden = false; m.textContent = e && e.code === "bad_time" ? L("המועד לא תקין.", "That date or time doesn't look right.") : errText(e); }
  $("cdSave").disabled = false;
});
async function callDone() {
  const id = S.open, l = S.leads.get(id) || S.openCopy; if (!l) return;
  try {
    const j = await fn("act", { id, callDone: true });
    const nl = fromRow(Object.assign(toRow(l), j.fields || {})); S.openCopy = nl; patch(id, nl); clearPend(id);
    toast(L("סומן: השיחה התקיימה", "Marked: call done")); renderLead(id, false); loadHist(id);
  } catch (e) { toast(errText(e), true); }
}
// any follow-up date in monday counts, with or without a time; Done and Lost don't
// the follow-up date the automation sets (no time) on the day a lead comes in isn't a booked call:
// that lead belongs in Call first (Jeinna, 12 Nov 2026)
function autoFu(l) { return !l.fuHasTime && !!l.created && iso(l.fuAt) === iso(l.created); }
function isCall(l) { return !!l.fuAt && l.status !== "Lost" && l.fuState !== "Done" && l.fuState !== "Lost" && !autoFu(l); }

/* ---------- delete a lead (here and in monday), after "Are you sure?" ---------- */
const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>';
function askDelete() {
  const id = S.open, l = S.leads.get(id) || S.openCopy; if (!l) return;
  const d = $("delDlg");
  $("delTtl").textContent = L("למחוק את ", "Delete ") + (l.name || "") + "?";
  $("delSub").textContent = L("הליד יימחק גם ב-monday (monday שומר אותו בסל המחזור שלו 30 יום). אי אפשר לבטל את זה מכאן.", "The lead is deleted in monday too (monday keeps it in its Trash for 30 days). You can't undo this from here.");
  $("delYes").textContent = L("כן, למחוק", "Yes, delete");
  $("delNo").textContent = L("ביטול", "Cancel");
  $("delYes").disabled = false;
  d.hidden = false; $("delNo").focus();
}
$("delNo").addEventListener("click", () => { $("delDlg").hidden = true; });
$("delDlg").addEventListener("click", (ev) => { if (ev.target.id === "delDlg") $("delDlg").hidden = true; });
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !$("delDlg").hidden) $("delDlg").hidden = true; });
$("delYes").addEventListener("click", async () => {
  const id = S.open, l = S.leads.get(id) || S.openCopy; if (!l) return;
  $("delYes").disabled = true;
  try {
    await fn("act", { id, delete: true });
    $("delDlg").hidden = true;
    S.leads.delete(id); S.openSec = null;
    closeLead();
    toast(L("נמחק: ", "Deleted: ") + (l.name || ""));
  } catch (e) {
    $("delYes").disabled = false;
    toast(e && e.code === "locked" ? (e.by || "") + L(" עובד/ת על הליד הזה עכשיו", " is working on this lead right now") : errText(e), true);
  }
});


/* ---------- your own monday key (Jeinna, 25 Nov 2026) ----------
   Every change goes to monday with the person's own key, so monday shows who did it. Someone whose key isn't set up
   yet can't work on leads: instead of saving, the app shows how to get the key, step by step, with small pictures. */
function showKeyGuide(refused) {
  const step = (n, title, pic) => '<li class="kstep"><span class="kn">' + n + '</span><div><b>' + title + '</b>' + pic + '</div></li>';
  const hi = (t) => '<span class="khi">' + t + '</span>';
  $("keyBody").innerHTML =
    '<b id="keyTtl">' + (refused ? L("monday דחה את המפתח שלך", "monday refused your key") : L("קודם מגדירים את המפתח שלך ל-monday", "First, set up your monday key")) + '</b>' +
    '<p>' + L("כל שינוי נשמר ב-monday בשמך, אז כל אחד צריך מפתח משלו. זה לוקח 2 דקות, פעם אחת.", "Every change is saved in monday under your name, so each person needs their own key. It takes 2 minutes, once.") + '</p>' +
    '<ol class="ksteps">' +
    step(1, L("פותחים את monday ולוחצים על התמונה שלך", "Open monday and tap your profile picture"),
      '<div class="kpic kbar"><span class="klogo">monday</span><span class="kdots"></span>' + hi('<span class="kav">' + esc(((S.me && S.me.name) || "?").charAt(0)) + '</span>') + '</div>') +
    step(2, L("לוחצים על Developers", "Tap Developers"),
      '<div class="kpic kmenu"><span>My profile</span>' + hi("Developers") + '<span>Log out</span></div>') +
    step(3, L("בתפריט משמאל לוחצים על API token", "In the menu on the left, tap API token"),
      '<div class="kpic kside"><span>My apps</span><span>API playground</span>' + hi("API token") + '<span>API analytics</span></div>') +
    step(4, L("לוחצים Show ואז Copy", "Tap Show, then Copy"),
      '<div class="kpic kfield"><span class="kdots2">••••••••••••</span><span class="kbtn">Show</span>' + hi('<span class="kbtn">Copy</span>') + '</div>') +
    step(5, L("שולחים את המפתח לג׳ינה, רק אליה", "Send the key to Jeinna, just to her"),
      '<p class="ksmall">' + L("בהודעה פרטית, לא בקבוצה. זה כמו סיסמה. ג׳ינה מוסיפה אותו, ואז אפשר לעבוד.", "In a private message, not a group. It works like a password. Jeinna adds it, then you can work.") + '</p>') +
    '</ol>' +
    '<div id="keyMsg" class="msg" hidden></div>' +
    '<div class="dlgbtns"><a class="soft" target="_blank" rel="noopener" href="https://matanwildphotography.monday.com/">' + L("פתיחת monday", "Open monday") + '</a><button type="button" class="dark" id="keyCheck">' + L("לבדוק שוב", "Check again") + '</button></div>';
  // no way out until the key is really there (Jeinna, 25 Nov 2026): no close button, no tapping outside
  $("keyDlg").hidden = false;
  $("keyCheck").addEventListener("click", async () => {
    const b = $("keyCheck"), m = $("keyMsg"); b.disabled = true; m.hidden = true;
    try {
      const j = await fn("act", { keycheck: true });
      if (j.own) { S.ownKey = true; $("keyDlg").hidden = true; toast("\u2713 " + L("המפתח שלך עובד. אפשר לעבוד.", "Your key works. You can work now.")); return; }
      m.textContent = L("עדיין לא. ג׳ינה עוד לא הוסיפה את המפתח שלך.", "Not yet. Jeinna hasn't added your key yet."); m.hidden = false;
    } catch (_) { m.textContent = L("לא הצלחנו לבדוק. מנסים שוב עוד רגע.", "Couldn't check. Try again in a moment."); m.hidden = false; }
    b.disabled = false;
  });
}
/* ---------- server calls ---------- */
async function fn(name, body) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw { code: "signed_out" };
  const r = await fetch(CFG.supabaseUrl + "/functions/v1/" + name, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token, apikey: CFG.supabaseAnonKey },
    body: JSON.stringify(body || {}),
    keepalive: !!(body && body.tap), // a tap's save finishes even when Call or WhatsApp opens another app right away
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) {
    const code = j.code || j.error || "error";
    if (code === "no_own_token" || code === "own_token_refused") { S.ownKey = false; showKeyGuide(code === "own_token_refused"); }
    throw { code, message: j.message || "", by: j.by || "" };
  }
  return j;
}

/* one tap = save the note (if any) and the answer to monday; the lead stays open until Back (Matan, 10 Nov 2026) */
async function finish(label, noAnswer, reason) {
  const id = S.open, l = S.leads.get(id) || S.openCopy; if (!l) return;
  const box = $("noteBox"), text = (box ? box.value : "").trim();
  if (!label && !noAnswer && !text) { toast(L("קודם כותבים הערה", "Write a note first"), true); return; }
  // The screen changes at once and monday is updated in the background (Jeinna, 13 Nov 2026: saves felt
  // slow). If monday refuses, the lead goes back to how it was and the note is put back to try again.
  const before = l, now = Date.now(), me = (S.me && S.me.name) || "", note = noAnswer ? "No answer" + (text ? "\n" + text : "") : text;
  const moving = !!label && label !== l.status;
  const guess = Object.assign({}, l, {
    status: moving ? label : l.status, stAt: label ? now : l.stAt, na: noAnswer ? (l.na || 0) + 1 : l.na, touch: now,
    last: note ? { t: note.slice(0, 400), at: now, by: me } : l.last,
    changedBy: me, changedAt: now, changedWhat: moving ? "Status → " + label + (reason ? " (" + reason + ")" : "") : noAnswer ? "No answer" : "Note",
  });
  const tmp = [];
  if (note) tmp.push({ id: "local-n-" + now, lead_id: id, kind: "note", text: note, by: me, at: now, source: "app" });
  if (moving) tmp.push({ id: "local-s-" + now, lead_id: id, kind: "status", text: (l.status || "—") + " → " + label + (reason ? " (" + reason + ")" : ""), by: me, at: now, source: "app" });
  try { localStorage.removeItem("mwpl.draft." + id); } catch (_) {}
  if (box && S.open === id) box.value = ""; // saved: the box empties (a redraw keeps whatever is still in it)
  if (S.open === id) { S.openCopy = guess; S.hist = tmp.concat(S.hist || []); }
  const wasSec = secOf(id);
  patch(id, guess); clearPend(id);
  // say right away, in plain words, where the lead is now (Jeinna, 25 Nov 2026: "always tell me where it went")
  const was = wasSec, now2 = secOf(id), nm = l.name || "";
  if (moving && now2 === null) toast("\u2713 " + nm + L(" עכשיו ״", " is now \u201c") + (STM[label] ? L(STM[label].he, label) : label) + L("״ ויצא/ה מהרשימה", "\u201d and left the list"));
  else if (now2 !== null && now2 !== was) toast("\u2713 " + L("נשמר. ", "Saved. ") + nm + L(" עבר/ה ל״", " moved to \u201c") + secName(now2) + L("״", "\u201d"));
  else toast("\u2713 " + (label ? L("נשמר: ", "Saved: ") + word(label) : L("נשמר", "Saved")) + (now2 !== null ? L(" · נשאר/ת ב״", " · still in \u201c") + secName(now2) + L("״", "\u201d") : ""));
  if (S.open === id) renderLead(id, false);
  S.saving = (S.saving || 0) + 1;
  try {
    const j = await fn("act", { id, label, noAnswer, reason, note: text });
    const nl = fromRow(Object.assign(toRow(S.leads.get(id) || guess), j.fields || {}));
    if (S.open === id) S.openCopy = nl;
    patch(id, nl);
  } catch (e) {
    if (S.open === id) { S.openCopy = before; S.hist = (S.hist || []).filter((h) => tmp.indexOf(h) < 0); }
    patch(id, before);
    if (text) { try { localStorage.setItem("mwpl.draft." + id, text); } catch (_) {} }
    if (S.open === id) { renderLead(id, false); if (text && $("noteBox")) $("noteBox").value = text; }
    const who = (before.name || "") + ": ";
    toast(who + (e && e.code === "locked" ? (e.by || "") + L(" עובד/ת על הליד הזה עכשיו. לא נשמר.", " is working on this lead right now. Not saved.") : L("לא נשמר. ", "Not saved. ") + errText(e)), true);
  } finally { S.saving--; }
}
// a save still on its way to monday: leaving the page would lose it
window.addEventListener("beforeunload", (ev) => { if (S.saving > 0) { ev.preventDefault(); ev.returnValue = ""; } });
function toRow(l) {
  return { id: l.id, name: l.name, status: l.status, phone: l.phone, email: l.email, source: l.source, interest: l.interest, about: l.about,
    lang: l.lang, fu_date: l.fuDate, created: l.created, ecb: l.ecb, mcb: l.mcb, ret: l.ret, na: l.na,
    last_t: l.last ? l.last.t : null, last_at: l.last ? l.last.at : 0, last_by: l.last ? l.last.by : "", st_at: l.stAt, touch: l.touch,
    changed_by: l.changedBy, changed_at: l.changedAt, changed_what: l.changedWhat, fu_at: l.fuAt, fu_state: l.fuState, fu_has_time: l.fuHasTime };
}
function patch(id, l) { l.id = id; S.leads.set(id, l); draw(); }

async function sync(manual) {
  if (S.syncing || !S.user) return;
  S.syncing = true; S.err = null; setSync(); draw();
  try {
    const j = await fn("sync", {});
    if (j.at) S.syncAt = +j.at;
    banner(null);
    if (manual) toast(L("מעודכן", "Up to date"));
  } catch (e) { S.err = e || {}; banner(errText(e), "", true); }
  S.syncing = false; setSync(); draw();
}

/* ---------- every way to reach a lead is recorded: Call, WhatsApp, Copy number (Jeinna with Matan's OK, 11 Nov 2026) ----------
   The tap is saved quietly. Back on the lead, it asks "How did it go?" until something is logged
   (No answer, a status, a note, a call scheduled). */
try { S.pend = JSON.parse(localStorage.getItem("mwpl.pend") || "null"); } catch (_) { S.pend = null; }
function logTap(id, kind) {
  if (!id || !S.me) return;
  const at = Date.now();
  S.pend = { id, kind, at }; try { localStorage.setItem("mwpl.pend", JSON.stringify(S.pend)); } catch (_) {}
  if (S.open === id) { S.hist.unshift({ id: "tap-local-" + at, lead_id: id, kind: "tap", text: kind, by: S.me.name, at, source: "app" }); }
  fn("act", { id, tap: kind }).catch(() => {}); // never in the way of the call itself
}
function clearPend(id) { if (S.pend && S.pend.id === id) { S.pend = null; try { localStorage.removeItem("mwpl.pend"); } catch (_) {} } }
function pendBox(id) {
  const p = S.pend; if (!p || p.id !== id) return "";
  const what = p.kind === "whatsapp" ? L("שלחת וואטסאפ", "You opened WhatsApp") : p.kind === "copy" ? L("העתקת את המספר", "You copied the number") : L("התקשרת", "You called");
  return '<div class="pend"><b>' + L("איך היה?", "How did it go?") + '</b><span>' + what + ' · ' + esc(when(p.at)) + '</span>' +
    '<div class="two"><button type="button" class="big wide st-na" data-na="1">' + L("לא ענה/תה", "No answer") + '</button>' +
    '<button type="button" class="soft" data-act="pendnote">' + L("לכתוב מה קרה", "Write what happened") + '</button>' +
    '<button type="button" class="soft" data-act="pendmore">' + L("לשנות סטטוס", "Change the status") + '</button></div></div>';
}
document.addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-tap]"); if (!t) return;
  const row = t.closest(".row"); logTap(row ? row.dataset.id : S.open, t.dataset.tap);
  if (S.open && !row) renderLead(S.open, false);
}, true);
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.open && S.pend && S.pend.id === S.open) renderLead(S.open, false); });

/* ---------- events ---------- */
$("list").addEventListener("click", (ev) => {
  const row = ev.target.closest(".row"), t = ev.target.closest("[data-act]"); if (!row || !t) return;
  if (row.classList.contains("locked")) { const k = lockOf(row.dataset.id); toast((k ? k.by_name : "") + L(" עובד/ת על הליד הזה עכשיו", " is working on this lead right now"), true); return; }
  if (t.dataset.act === "call") { const id = row.dataset.id; setTimeout(() => openLead(id), 400); return; }
  openLead(row.dataset.id);
});
$("leadBody").addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-act],[data-st],[data-na],[data-lost],[data-tpl]"); if (!t) return;
  if (t.dataset.lost) { // nobody has tried this lead yet: say why before it's Lost (everyone, Matan included; 11 Nov 2026)
    const l = S.leads.get(S.open) || S.openCopy, nb = $("noteBox");
    if (l && !l.na && !S.hist.some((x) => isTry(x, S.hist)) && !(nb && nb.value.trim())) {
      const g = $("lostGate"); g.hidden = false; toast(L("אף אחד עוד לא התקשר. כותבים למה לא רלוונטי.", "Nobody has called yet. Write why it's Lost."), true); nb.focus(); nb.scrollIntoView({ block: "center", behavior: "smooth" }); return;
    }
    finish("Lost", false, t.dataset.lost); return;
  }
  if (t.dataset.st === "Lost") { const w = $("lostWhy"); w.hidden = false; w.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
  if (t.dataset.st) { finish(t.dataset.st, false); return; }
  if (t.dataset.na) { finish(null, true); return; }
  if (t.dataset.act === "back") { closeLead(); return; }
  if (t.dataset.act === "pendnote") { const nb = $("noteBox"); nb.focus(); nb.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
  if (t.dataset.act === "pendmore") { $("answers").scrollIntoView({ block: "center", behavior: "smooth" }); return; }
  if (t.dataset.act === "delete") { askDelete(); return; }
  if (t.dataset.act === "schedule") { scheduleDialog(); return; }
  if (t.dataset.act === "calldone") { callDone(); return; }
  if (t.dataset.act === "preview") { previewDialog(); return; }
  if (t.dataset.tpl) { S.tplLang = t.dataset.tpl; renderLead(S.open, false); return; }
  if (t.dataset.act === "copywa" || t.dataset.act === "copymail" || t.dataset.act === "copysubj") {
    const l = S.leads.get(S.open) || S.openCopy; if (!l) return; const lang = leadLang(l);
    if (t.dataset.act === "copywa") copyText(waText(l, lang));
    if (t.dataset.act === "copysubj") copyText(mailSubject(l, lang));
    if (t.dataset.act === "copymail") copyHtml(mailHtml(l, lang), mailPlain(l, lang));
    return;
  }
  if (t.dataset.act === "noteonly") { finish(null, false); return; }
  if (t.dataset.act === "copy") {
    const v = t.dataset.v;
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast(L("המספר הועתק", "Number copied"))).catch(() => toast(v));
  }
});
$("leadBody").addEventListener("input", (ev) => {
  if (ev.target.id !== "noteBox" || !S.open) return;
  try { const v = ev.target.value; if (v.trim()) localStorage.setItem("mwpl.draft." + S.open, v); else localStorage.removeItem("mwpl.draft." + S.open); } catch (_) {}
});
$("q").addEventListener("input", function () { S.q = this.value; draw(); });
$("tabs").addEventListener("click", (ev) => {
  if (ev.target.closest("[data-calls]")) { enterFocus("__calls"); return; }
  const b = ev.target.closest("[data-tab]"); if (!b) return;
  if (S.inFocus) { S.tab = -1; enterFocus(null); } // back to the full list, then jump
  const i = +b.dataset.tab, h = $("sec-" + i);
  if (!h) { toast(TABS()[i] + L(": אין כאן אף אחד.", ": nobody here.")); return; }
  setTab(i);
  window.scrollTo(0, Math.max(0, h.getBoundingClientRect().top + window.scrollY - $("tabwrap").offsetHeight - 6));
  S.jumpY = window.scrollY; // keep the tapped tab until you scroll away yourself (the end of the list can't reach the top)
});
// the underline follows the section you're looking at while you scroll
function setTab(i) {
  if (S.tab === i) return;
  S.tab = i;
  document.querySelectorAll("#tabs .tab[data-tab]").forEach((t) => { const on = +t.dataset.tab === i; t.classList.toggle("on", on); t.setAttribute("aria-selected", on); if (on) { const bar = $("tabs"), r = t.getBoundingClientRect(), br = bar.getBoundingClientRect(); if (r.left < br.left || r.right > br.right) { bar.scrollLeft += (r.left + r.width / 2) - (br.left + br.width / 2); tabArrows(); } } });
}
window.addEventListener("scroll", () => {
  if ($("tabwrap").hidden || $("home").hidden || S.inFocus) return;
  const y = $("tabwrap").getBoundingClientRect().bottom + 12; let cur = null;
  document.querySelectorAll("#list .sec").forEach((h) => { if (h.getBoundingClientRect().top <= y) cur = +h.id.slice(4); });
  if (cur === null) { const f = document.querySelector("#list .sec"); cur = f ? +f.id.slice(4) : 0; }
  // while you scroll, a small label under the tabs says which section you're in
  showPill(S.jumpY != null && Math.abs(window.scrollY - S.jumpY) < 40 ? S.tab : cur);
  if (S.jumpY != null) { if (Math.abs(window.scrollY - S.jumpY) < 40) return; S.jumpY = null; }
  setTab(cur);
}, { passive: true });
function showPill(i) {
  const p = $("secPill"), h = $("sec-" + i);
  if (window.scrollY < 30 || !h) { p.classList.remove("on"); return; }
  const n = h.querySelector(".sr") ? h.querySelector(".sr").textContent : "";
  p.textContent = n.replace(/ (\d+)$/, " · $1");
  p.classList.add("on");
  clearTimeout(showPill.t); showPill.t = setTimeout(() => p.classList.remove("on"), 1400);
}
// arrows show there are more tabs (swipe the bar, or tap an arrow)
function tabArrows() {
  const t = $("tabs"), rtl = getComputedStyle(t).direction === "rtl";
  const max = t.scrollWidth - t.clientWidth, pos = Math.abs(t.scrollLeft);
  $("tPrev").hidden = pos < 4; $("tNext").hidden = pos > max - 4 || max < 4;
  $("tPrev").textContent = rtl ? "›" : "‹"; $("tNext").textContent = rtl ? "‹" : "›";
}
$("tabs").addEventListener("scroll", tabArrows, { passive: true });
window.addEventListener("resize", tabArrows);
function slideTabs(dir) { const t = $("tabs"), rtl = getComputedStyle(t).direction === "rtl"; t.scrollLeft += dir * (rtl ? -1 : 1) * t.clientWidth * 0.7; tabArrows(); }
$("tNext").addEventListener("click", () => slideTabs(1));
$("tPrev").addEventListener("click", () => slideTabs(-1));
$("lang").addEventListener("click", () => {
  S.lang = S.lang === "he" ? "en" : "he";
  try { localStorage.setItem("mwpl.lang", S.lang); } catch (_) {}
  render(); setSync();
});
$("banner").addEventListener("click", (ev) => { if (ev.target.id === "retry") sync(true); });
$("signout").addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });
let rq = 0;
function draw() { cancelAnimationFrame(rq); rq = requestAnimationFrame(render); }
function setSync() {
  const d = $("dot"), t = $("sync");
  d.className = "live" + (S.syncing ? " busy" : S.err ? " err" : S.syncAt || S.metaAt ? " on" : "");
  t.textContent = S.syncing ? L("מסתנכרן עם monday…", "Syncing with monday…") : S.err ? L("אין חיבור ל-monday", "Not connected to monday") : Math.max(S.syncAt, S.metaAt) ? L("מסונכרן עם monday · ", "In sync with monday · ") + ago(Math.max(S.syncAt, S.metaAt)) : L("מתחבר…", "Connecting…");
}
function banner(msg, kind, retry) {
  const b = $("banner"); if (!msg) { b.hidden = true; return; }
  b.className = "banner" + (kind ? " " + kind : "");
  b.innerHTML = esc(msg) + (retry ? '<button type="button" id="retry">' + L("לנסות שוב", "Try again") + '</button>' : "");
  b.hidden = false;
}
function errText(e) {
  const c = e && e.code;
  if (c === "no_token") return L("החיבור ל-monday עוד לא הוגדר (חסר מפתח API). הרשימה השמורה מוצגת.", "The monday connection isn't set up yet (no API token). Showing the saved list.");
  if (c === "no_own_token") return L("המפתח האישי שלך ל-monday עוד לא הוגדר, אז זה לא נשמר. מבקשים מג׳ינה להגדיר אותו.", "Your own monday key isn't set up yet, so this wasn't saved. Ask Jeinna to set it up.");
  if (c === "own_token_refused") return L("monday דחה את המפתח האישי שלך, אז זה לא נשמר. יוצרים מפתח חדש ומבקשים מג׳ינה לעדכן.", "monday refused your own key, so this wasn't saved. Make a new key in monday and ask Jeinna to update it.");
  if (c === "needs_reauth") return L("monday דחה את מפתח ה-API. צריך מפתח חדש.", "monday refused the API token. A new token is needed.");
  if (c === "not_team" || c === "signed_out") return L("צריך להתחבר מחדש.", "Please sign in again.");
  if (c === "no_delete") return L("רק מתן וג׳ינה יכולים למחוק לידים.", "Only Matan and Jeinna can delete leads.");
  if (c === "note_required") return L("קודם כותבים הערה", "Write a note first");
  if (c === "tool_error") return L("monday החזיר שגיאה: ", "monday returned an error: ") + ((e && e.message) || "");
  return L("monday לא עונה כרגע. מוצגת הרשימה האחרונה שנשמרה.", "monday isn't answering right now. Showing the last saved list.");
}

/* ---------- Report: how many leads each person worked on (Jeinna, 11 Nov 2026) ----------
   Counts every note, status change and call each person made, in this app and directly in monday,
   from 1 Nov 2026 (Jeinna, 11 Nov 2026; MWP Leads' record itself starts 13 Oct 2026). Claude and automations aren't counted for anyone.
   A lead counts once per person in the period, however many things they did on it. Israel days. */
// everyone on the team list (filled at sign-in, so new people show up by themselves; Jeinna, 18 Dec 2026),
// plus people who left: they show only in a period where they did something
const REP_PAST = []; // people who left (Eliran, Roy) are removed from the lists (Jeinna, 20 Dec 2026); their history stays on the leads
let REP_PEOPLE = ["Jeinna", "Matan", "Emilia"].concat(REP_PAST);
const REP_HE = { Jeinna: "ג׳ינה", Matan: "מתן", Emilia: "אמיליה", Lital: "ליטל" };
function repName(p) { return L(REP_HE[p] || p, p); }
async function loadRepPeople() {
  const { data } = await sb.from("team").select("name");
  const now = (Array.isArray(data) ? data : []).map((t) => t.name).filter(Boolean);
  if (now.length) REP_PEOPLE = now.concat(REP_PAST.filter((p) => now.indexOf(p) < 0));
}
const REP_START = "2026-11-01"; // the report counts from 1 Nov 2026 (Jeinna, 11 Nov 2026)
const R = { mode: "week", flags: "", day: null, from: REP_START, to: null, open: {}, openLost: {}, metric: "leads", rows: null, lh: {}, key: "", busy: false };
// Israel midnight of a calendar day "YYYY-MM-DD"
function ilMid(ymd) { const [y, m, d] = ymd.split("-").map(Number), u = Date.UTC(y, m - 1, d); return u - ilOffset(u); }
function addDays(ymd, n) { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
function addMonths(ymd, n) { const [y, m] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10); }
function dow(ymd) { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
function fmtDay(ymd, withYear) {
  const [y, m, d] = ymd.split("-").map(Number), o = { day: "numeric", month: "short", timeZone: "UTC" };
  if (withYear) o.year = "numeric";
  return new Intl.DateTimeFormat(S.lang === "he" ? "he-IL" : "en-GB", o).format(new Date(Date.UTC(y, m - 1, d)));
}
// the period on screen: [first day, last day] in Israel dates, plus its label
function repRange() {
  const today = iso(Date.now()), d = R.day || today;
  if (R.mode === "day") return { a: d, b: d, label: d === today ? L("היום", "Today") : d === addDays(today, -1) ? L("אתמול", "Yesterday") : fmtDay(d, false) };
  if (R.mode === "week") { const a = addDays(d, -dow(d)), b = addDays(a, 6); return { a, b, label: a === addDays(today, -dow(today)) ? L("השבוע", "This week") : fmtDay(a) + " – " + fmtDay(b) }; }
  if (R.mode === "month") {
    const a = d.slice(0, 8) + "01", b = addDays(addMonths(a, 1), -1), [y, m] = a.split("-").map(Number);
    return { a, b, label: a === today.slice(0, 8) + "01" ? L("החודש", "This month") : new Intl.DateTimeFormat(S.lang === "he" ? "he-IL" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1))) };
  }
  if (R.mode === "all") return { a: REP_START, b: today, label: L("מאז ההתחלה", "Since the start") };
  const a = R.from || REP_START, b = R.to || today;
  return a <= b ? { a, b, label: fmtDay(a, true) + " – " + fmtDay(b, true) } : { a: b, b: a, label: fmtDay(b, true) + " – " + fmtDay(a, true) };
}
function repStep(n) {
  const d = R.day || iso(Date.now());
  R.day = R.mode === "day" ? addDays(d, n) : R.mode === "week" ? addDays(d, 7 * n) : addMonths(d.slice(0, 8) + "01", n);
  renderReport(); loadReport();
}
async function loadReport() {
  const r = repRange(), t0 = ilMid(r.a), t1 = ilMid(addDays(r.b, 1)), key = t0 + "-" + t1;
  if (R.key === key && R.rows) return;
  R.key = key; R.rows = null; R.busy = true; renderReport();
  let out = [], o = 0;
  for (;;) { // 3 minutes either side, to see the Claude note that goes with a status change
    const { data, error } = await sb.from("lead_updates").select("id,lead_id,kind,text,by,at,bot,source")
      .gte("at", t0 - 180000).lt("at", t1 + 3 * 36e5).order("at", { ascending: true }).range(o, o + 999);
    if (R.key !== key) return;
    if (error) { R.busy = false; R.err = true; renderReport(); return; }
    out = out.concat(data || []); if (!data || data.length < 1000) break; o += 1000;
  }
  // every lead marked Lost in the period: its whole history, to see what happened before and after
  const ids = [...new Set(out.filter((h) => h.kind === "status" && /→\s*Lost/.test(h.text || "") && +h.at >= t0 && +h.at < t1).map((h) => h.lead_id))], lh = {};
  for (let i = 0; i < ids.length; i += 80) {
    const { data, error } = await sb.from("lead_updates").select("id,lead_id,kind,text,by,at,bot,source").in("lead_id", ids.slice(i, i + 80)).order("at", { ascending: true }).limit(5000);
    if (R.key !== key) return;
    if (error) { R.busy = false; R.err = true; renderReport(); return; }
    (data || []).forEach((h) => { (lh[h.lead_id] = lh[h.lead_id] || []).push(h); });
  }
  R.rows = out; R.lh = lh; R.busy = false; R.err = false; R.t0 = t0; R.t1 = t1; renderReport();
}
// Scoring the work, not the clicks (Jeinna with Matan's OK, 11 Nov 2026; the rules apply to everyone):
// - Calls made: Call / WhatsApp taps in MWP Leads and No answer presses.
// - Moved forward: leads a person took to In conversation, Qualified, Offer sent, Committed or Won. The ranking.
// - Lost without trying: a Lost is fine after 3 No answers, or with a reason and at least one try before it
//   (a tap, No answer, a scheduled call or a note by a person). Anything else is flagged; a change made
//   straight in monday has no reason, so it's flagged unless there were 3 No answers.
// - Cleanup: 5+ changes to the same status by one person within 10 minutes. Shown apart, out of the score.
const FORWARD = ["In conversation", "Qualified", "Offer sent", "Committed", "Won"];
const NA_RE = /^(No answer|לא ענה)/;
// "no answer" typed as a note instead of pressing the button (Jeinna, 23 Dec 2026). It counts as a call only when that
// person has no call already counted on the lead in the 3 hours before, so nobody's call is counted twice.
const NA_TYPED = /אין מענה|לא היה מענה|לא (ענה|ענתה|ענו|עונה|עונים)|מנוי (ה)?לא זמין|^\s*לא זמינ?ה?[\s.,!]*$|מענה (ה)?קולי|תא קולי|(פלאפון|טלפון|נייד) (שלו |שלה |היה )?כבוי|did(n't| not) answer|not answering|voice ?mail/i;
function isTry(x, hist) {
  if (REP_PEOPLE.indexOf(histWho(x, hist)) < 0) return false;
  return x.kind === "tap" || x.kind === "call" || x.kind === "note";
}
function repCount() {
  const by = {}, other = {}, seen = {}, lead = {}, called = {}; // called: the last call counted, per person and lead
  REP_PEOPLE.forEach((p) => { by[p] = { leads: new Map(), notes: 0, calls: 0, logged: 0, taps: [], sched: 0, fwd: new Map(), lostOk: 0, lostBad: [], clean: [], ch: [] }; });
  (R.rows || []).forEach((h) => { (lead[h.lead_id] = lead[h.lead_id] || []).push(h); });
  (R.rows || []).forEach((h) => {
    const at = +h.at; if (at < R.t0 || at >= R.t1) return;
    const who = histWho(h, lead[h.lead_id]);
    const p = REP_PEOPLE.indexOf(who) >= 0 ? by[who] : null;
    if (!p) { const k = who === "Claude" ? "Claude" : L("אוטומציה", "Automation"); other[k] = (other[k] || 0) + 1; return; }
    const to = h.kind === "status" ? String(h.text || "").split("→").pop().trim() : "";
    if (h.kind === "status") { // the same change seen twice (from this app and from monday's log) counts once
      const k = h.lead_id + "|" + who + "|" + to;
      if (seen[k] && Math.abs(seen[k] - at) < 300000) return; seen[k] = at;
      p.ch.push({ id: h.lead_id, at, to, base: to.replace(/\s*\(.*\)$/, ""), src: h.source });
    } else if (h.kind === "tap") { p.calls++; called[who + "|" + h.lead_id] = at; p.taps.push({ id: h.lead_id, at, kind: h.text }); }
    else if (h.kind === "call") { if (h.text !== "done") p.sched++; else p.logged++; }
    else { p.notes++; p.logged++; const n = unsignNote(h.text), ck = who + "|" + h.lead_id;
      if (NA_RE.test(n) || (NA_TYPED.test(n) && !(called[ck] && at - called[ck] < 108e5))) { p.calls++; called[ck] = at; } }
    const was = p.leads.get(h.lead_id);
    if (!was || was.at <= at) p.leads.set(h.lead_id, { at, kind: h.kind, text: h.kind === "status" ? to : h.kind === "call" ? h.text : h.kind === "tap" ? h.text : String(h.text || ""), n: (was ? was.n : 0) + 1 });
    else was.n++;
  });
  REP_PEOPLE.forEach((who) => {
    const p = by[who];
    // a tap with nothing logged by the same person on that lead within 3 hours: "Called, no outcome"
    p.noOut = []; const tapSeen = new Set();
    p.taps.forEach((e) => {
      if (tapSeen.has(e.id + "|" + Math.floor(e.at / 108e5))) return; tapSeen.add(e.id + "|" + Math.floor(e.at / 108e5));
      const ok = (lead[e.id] || []).some((x) => x.kind !== "tap" && +x.at >= e.at && +x.at <= e.at + 108e5 && histWho(x, lead[e.id]) === who);
      if (!ok) p.noOut.push(e);
    });
    p.ch.forEach((e) => {
      e.bulk = p.ch.filter((o) => o.base === e.base && Math.abs(o.at - e.at) <= 6e5).length >= 5;
      if (e.bulk) { p.clean.push(e); return; }
      if (FORWARD.indexOf(e.base) >= 0) p.fwd.set(e.id, e);
      if (e.base === "Lost") {
        const hist = R.lh[e.id] || lead[e.id] || [], before = hist.filter((x) => +x.at < e.at);
        const tries = before.filter((x) => isTry(x, hist)).length, na = before.filter((x) => x.kind === "note" && NA_RE.test(unsignNote(x.text)) && REP_PEOPLE.indexOf(histWho(x, hist)) >= 0).length;
        const reason = /\(.+\)/.test(e.to);
        if (na >= 3 || (reason && tries >= 1)) p.lostOk++;
        else p.lostBad.push({ id: e.id, at: e.at, why: !tries ? "notry" : "noreason", na, monday: e.src === "monday" });
      }
    });
  });
  return { by, other };
}
function repWhat(x) {
  if (x.kind === "status") { const m = /^([^(]+?)\s*(\((.+)\))?$/.exec(x.text) || []; const s = STM[(m[1] || "").trim()]; return L("סטטוס ← ", "Status → ") + (s ? L(s.he, s.en) : x.text) + (m[3] ? " (" + m[3] + ")" : ""); }
  if (x.kind === "call") return x.text === "done" ? L("השיחה התקיימה", "Call done") : L("שיחה נקבעה: ", "Call scheduled: ") + x.text;
  if (x.kind === "tap") return x.text === "whatsapp" ? L("פתח/ה וואטסאפ", "Opened WhatsApp") : x.text === "copy" ? L("העתיק/ה את המספר", "Copied the number") : L("לחץ/ה להתקשר", "Tapped Call");
  const t = unsignNote(x.text); return t.length > 70 ? t.slice(0, 70) + "…" : t;
}
// the note text without its "— Name · date" signature
function unsignNote(t) { return String(t || "").replace(/\n?\s*— [^\n—·]{1,40}?\s*(·[^\n—]{0,40})?\s*$/, "").replace(/\s+/g, " ").trim(); }
function leadLink(id) {
  const l = S.leads.get(id);
  return l ? '<button type="button" class="rlead" data-lead="' + esc(id) + '">' + esc(l.name || "") + '</button>'
    : '<a class="rlead closed" target="_blank" rel="noopener" href="https://matanwildphotography.monday.com/boards/' + BOARD + '/pulses/' + esc(id) + '">' + L("ליד סגור (פתיחה ב-monday)", "Closed lead (open in monday)") + '</a>';
}
function renderReport() {
  if ($("report").hidden) return;
  const r = repRange(), modes = [["day", L("יום", "Day")], ["week", L("שבוע", "Week")], ["month", L("חודש", "Month")], ["all", L("הכול", "All")], ["custom", L("טווח", "Range")]];
  const today = iso(Date.now()), canNext = R.mode !== "all" && R.mode !== "custom" && r.b < today;
  let h = '<button type="button" class="back" data-r="close">✕ ' + L("סגירה", "Close") + '</button>' +
    '<h2 class="name">' + L("דוח עבודה", "Work report") + '</h2>';
  h += '<div class="rseg" role="tablist">' + modes.map((m) => '<button type="button" role="tab" data-mode="' + m[0] + '"' + (R.mode === m[0] ? ' class="on" aria-selected="true"' : "") + '>' + m[1] + '</button>').join("") + '</div>';
  if (R.mode === "custom") h += '<div class="rcustom"><label>' + L("מ-", "From") + '<input type="date" id="rFrom" min="' + REP_START + '" max="' + today + '" value="' + esc(R.from || REP_START) + '"></label><label>' + L("עד", "To") + '<input type="date" id="rTo" min="' + REP_START + '" max="' + today + '" value="' + esc(R.to || today) + '"></label></div>';
  h += '<div class="rper">' + (R.mode !== "all" && R.mode !== "custom" ? '<button type="button" class="rarr" data-step="-1" aria-label="' + L("הקודם", "Previous") + '">' + L("›", "‹") + '</button>' : "") +
    '<b>' + esc(r.label) + '</b>' + (R.mode !== "all" && R.mode !== "custom" ? '<button type="button" class="rarr" data-step="1"' + (canNext ? "" : " disabled") + ' aria-label="' + L("הבא", "Next") + '">' + L("‹", "›") + '</button>' : "") + '</div>';
  if (R.err) h += '<div class="empty">' + L("הדוח לא נטען. ", "The report didn't load. ") + '<button type="button" class="soft" data-r="retry">' + L("לנסות שוב", "Try again") + '</button></div>';
  else if (!R.rows) h += '<div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  else {
    const { by, other } = repCount();
    // simple numbers only (Jeinna, 11 Nov 2026): no details, no lists
    const won = (p) => [...by[p].fwd.values()].filter((e) => e.base === "Won").length;
    const lost = (p) => new Set(by[p].ch.filter((e) => !e.bulk && e.base === "Lost").map((e) => e.id)).size;
    const ranked = REP_PEOPLE.filter((p) => REP_PAST.indexOf(p) < 0 || by[p].leads.size > 0).sort((a, b) => by[b].fwd.size - by[a].fwd.size || by[b].calls - by[a].calls); // no red flags (Jeinna, 21 Dec 2026)
    const cols = [[L("שיחות", "Calls"), (p) => by[p].calls, ""], [L("התקדמו", "Moved forward"), (p) => by[p].fwd.size, "good"], [L("נרשמו", "Won"), won, "good"], [L("לא רלוונטי", "Lost"), lost, ""]];
    h += '<div class="rtab"><table><thead><tr><th></th>' + cols.map((c) => '<th>' + c[0] + '</th>').join("") + '</tr></thead><tbody>' +
      ranked.map((p) => '<tr><th>' + esc(repName(p)) + '</th>' + cols.map((c) => { const v = c[1](p);
        return '<td class="' + (v ? c[2] : "zero") + '">' + v + '</td>'; }).join("") + '</tr>').join("") +
      '</tbody></table></div>';
    // what each number means, one short line each (Jeinna, 11 Nov 2026)
    const legend = [
      [L("שיחות", "Calls"), L("לחיצות על להתקשר, וואטסאפ, העתקת מספר ולא ענה, והערות שכתוב בהן שלא ענו", "Taps on Call, WhatsApp, Copy number and No answer, and notes saying there was no answer"), ""],
      [L("התקדמו", "Moved forward"), L("לידים שעברו קדימה: בשיחה, מתאים, נשלחה הצעה, התחייב/ה או נרשם/ה", "Leads moved ahead: In conversation, Qualified, Offer sent, Committed or Won"), "good"],
      [L("נרשמו", "Won"), L("לידים שנרשמו", "Leads who signed up"), "good"],
      [L("לא רלוונטי", "Lost"), L("לידים שסומנו לא רלוונטי", "Leads marked Lost"), ""]];
    // hidden until asked: a small table of what each number means
    h += '<details class="rleg"><summary>' + L("מה המספרים אומרים?", "What do the numbers mean?") + '</summary><table>' +
      legend.map((x) => '<tr><th class="' + x[2] + '">' + x[0] + '</th><td>' + x[1] + '</td></tr>').join("") +
      '<tr><th>' + L("לא נספרים", "Not counted") + '</th><td>' + L("Claude, אוטומציות, ושינויים בבת אחת (5+ תוך 10 דקות)", "Claude, automations, and bulk changes (5+ within 10 minutes)") + '</td></tr>' +
      '</table><p>' + L("מ-1.11.2026, שעון ישראל.", "From 1 Nov 2026, Israel time.") + '</p></details>';
  }
  $("repBody").innerHTML = h;
}
// how many leads were moved to each status, in the board's order; statuses nobody moved to are left out
function stGrid(to) {
  const c = ST.filter((x) => to[x.k] && to[x.k].size).concat(Object.keys(to).filter((k) => !STM[k]).map((k) => ({ k, c: "na", he: k, en: k }))); // e.g. Community
  if (!c.length) return '<div class="rbits">' + L("לא שינה/תה סטטוס בתקופה הזו.", "No status changes in this period.") + '</div>';
  return '<div class="rst">' + c.map((x) => '<div class="rs st-' + x.c + '"><b>' + to[x.k].size + '</b><span>' + esc(L(x.he, x.en)) + '</span></div>').join("") + '</div>';
}
function openReport() { $("report").hidden = false; $("home").hidden = true; R.y = window.scrollY; renderReport(); loadReport(); $("report").scrollTop = 0; }
function closeReport() { $("report").hidden = true; $("home").hidden = !S.user; render(); window.scrollTo(0, R.y || 0); }
$("repBtn").addEventListener("click", openReport);
$("report").addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.r === "close") return closeReport();
  if (b.dataset.r === "retry") { R.key = ""; return loadReport(); }
  if (b.dataset.mode) { R.mode = b.dataset.mode; R.day = null; R.open = {}; renderReport(); return loadReport(); }
  if (b.dataset.step) return repStep(+b.dataset.step);
  if (b.dataset.who) { R.open[b.dataset.who] = !R.open[b.dataset.who]; return renderReport(); }
  if (b.dataset.lead) openLead(b.dataset.lead);
});
$("report").addEventListener("change", (ev) => {
  if (ev.target.id === "rFrom") R.from = ev.target.value || REP_START;
  else if (ev.target.id === "rTo") R.to = ev.target.value || null;
  else return;
  renderReport(); loadReport();
});

/* ---------- Jeinna only: a person filter next to Report (Jeinna, 18 Dec 2026) ----------
   Same list, same tabs; it only keeps the leads that person ever worked on (notes, status changes, calls, taps).
   Claude and automations don't count. */
const WHO_EMAIL = "jlouise@matanwildphotography.com";
S.who = ""; S.whoIds = null; S.whoKey = "";
function isWhoBoss() { return !!(S.me && String(S.me.email || "").toLowerCase() === WHO_EMAIL); }
async function loadWhoPeople() {
  const sel = $("whoSel");
  if (!isWhoBoss()) { sel.hidden = true; return; }
  const { data } = await sb.from("team").select("name");
  const names = (Array.isArray(data) ? data : []).map((t) => t.name).filter(Boolean);
  REP_PAST.forEach((p) => { if (names.indexOf(p) < 0) names.push(p); }); // people who left
  sel.innerHTML = '<option value="">' + L("כולם", "Everyone") + '</option>' + names.map((n) => '<option value="' + esc(n) + '">' + esc(repName(n)) + '</option>').join("");
  sel.value = S.who; sel.hidden = false;
}
async function loadWho() {
  const who = S.who, key = who + "|" + Date.now();
  S.whoKey = key; S.whoIds = null; render();
  if (!who) return;
  let out = [], o = 0;
  for (;;) {
    const { data, error } = await sb.from("lead_updates").select("id,lead_id,kind,text,by,at,bot,source").in("kind", ["status", "note", "call", "tap"]).order("at", { ascending: true }).range(o, o + 999);
    if (S.whoKey !== key) return;
    if (error) { toast(L("הסינון לא נטען. נסו שוב.", "The filter didn't load. Try again."), true); S.who = ""; $("whoSel").value = ""; render(); return; }
    out = out.concat(data || []); if (!data || data.length < 1000) break; o += 1000;
  }
  const per = {}; out.forEach((h) => { (per[h.lead_id] = per[h.lead_id] || []).push(h); });
  S.whoIds = new Set(out.filter((h) => histWho(h, per[h.lead_id]) === who).map((h) => h.lead_id));
  render();
}
$("whoSel").addEventListener("change", function () { S.who = this.value; render.h = ""; window.scrollTo(0, 0); loadWho(); });

/* ---------- sign-in: email + password (accounts are made by Jeinna in Supabase; no emails are sent) ---------- */
function renderSignin() {
  $("siTtl").textContent = L("MWP לידים", "MWP Leads");
  $("siSub").textContent = L("נכנסים עם המייל של הצוות והסיסמה.", "Sign in with your team email and password.");
  $("siEmail").placeholder = L("המייל שלך", "Your email");
  $("siPass").placeholder = L("סיסמה", "Password");
  $("siBtn").textContent = L("כניסה", "Sign in");
  $("pwTtl").textContent = L("בוחרים סיסמה משלך", "Choose your own password");
  $("pwSub").textContent = L("נכנסת עם הסיסמה הזמנית. בוחרים סיסמה חדשה (לפחות 8 תווים).", "You signed in with the starting password. Choose a new one (at least 8 characters).");
  $("pw1").placeholder = L("סיסמה חדשה", "New password");
  $("pw2").placeholder = L("שוב, לבדיקה", "Again, to check");
  $("pwSave").textContent = L("שמירת הסיסמה", "Save password");
  $("pwLater").textContent = L("אחר כך", "Later");
  $("chpw").textContent = L("שינוי סיסמה", "Change password");
}
$("siForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const email = $("siEmail").value.trim().toLowerCase(), m = $("siMsg");
  $("siBtn").disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email, password: $("siPass").value });
  $("siBtn").disabled = false;
  if (error) {
    m.hidden = false; m.className = "msg bad";
    m.textContent = /invalid login credentials/i.test(error.message) ? L("המייל או הסיסמה לא נכונים.", "Wrong email or password.")
      : /rate limit|too many/i.test(error.message) ? L("יותר מדי ניסיונות. מנסים שוב בעוד כמה דקות.", "Too many tries. Try again in a few minutes.")
      : error.message;
    return;
  }
  $("siPass").value = ""; m.hidden = true;
});
// the starting password must be replaced: until a person chooses their own, the box shows after every sign-in
function needsPw(user) { return !!user && !(user.user_metadata && user.user_metadata.own_password); }
function showPw(force) {
  const box = $("pwBox");
  box.hidden = !(force || needsPw(S.user));
  $("pwLater").hidden = !!force ? false : false;
  if (!box.hidden) { $("pwMsg").hidden = true; $("pw1").value = ""; $("pw2").value = ""; }
}
$("chpw").addEventListener("click", () => { showPw(true); window.scrollTo(0, 0); $("pw1").focus(); });
$("pwLater").addEventListener("click", () => { $("pwBox").hidden = true; });
$("pwBox").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const a = $("pw1").value, b = $("pw2").value, m = $("pwMsg");
  m.hidden = false; m.className = "msg bad";
  if (a.length < 8) { m.textContent = L("לפחות 8 תווים.", "At least 8 characters."); return; }
  if (a !== b) { m.textContent = L("שתי הסיסמאות לא זהות.", "The two passwords don't match."); return; }
  $("pwSave").disabled = true;
  const { data, error } = await sb.auth.updateUser({ password: a, data: { own_password: true } });
  $("pwSave").disabled = false;
  if (error) { m.textContent = /same|different from the old/i.test(error.message) ? L("בוחרים סיסמה שונה מהקודמת.", "Choose a password different from the old one.") : error.message; return; }
  if (data && data.user) S.user = data.user;
  $("pwBox").hidden = true; toast(L("הסיסמה נשמרה", "Password saved"));
});

/* ---------- boot ---------- */
async function loadAll() {
  const { data, error } = await sb.from("leads").select("*").limit(1000);
  if (error) { banner(L("הרשימה השמורה לא נטענה.", "The saved list didn't load."), "", true); S.dbReady = true; draw(); return; }
  const m = new Map(); (data || []).forEach((r) => m.set(r.id, fromRow(r)));
  S.leads = m; S.dbReady = true; draw();
}
async function loadLocks() {
  const { data } = await sb.from("lead_locks").select("*");
  S.locks = new Map((data || []).map((k) => [k.lead_id, k])); draw();
}
async function loadMeta() {
  const { data } = await sb.from("sync_meta").select("at").eq("id", 1).maybeSingle();
  S.metaAt = (data && +data.at) || 0; setSync();
}
async function start(user) {
  S.user = user;
  // a lead that was open before a refresh (or named by a link from MWP Desk) opens again. Until it's ready the screen
  // says so, instead of showing the list for a moment first (Jeinna, 22 Dec 2026: the list flashed, then the lead)
  let was = null; try { was = localStorage.getItem("mwpl.open"); } catch (_) {}
  const showList = () => { $("lead").hidden = true; $("home").hidden = false; };
  $("signin").hidden = true;
  if (was) { $("home").hidden = true; $("leadBody").innerHTML = '<div class="opening" role="status">' + L("פותחים את הליד…", "Opening the lead…") + '</div>'; $("lead").hidden = false; }
  else $("home").hidden = false;
  showPw(false);
  const { data: me } = await sb.from("team").select("name,email,can_delete").eq("email", (user.email || "").toLowerCase()).maybeSingle();
  S.me = me || null;
  if (!me) { showList(); S.dbReady = true; banner(L("המייל הזה לא ברשימת הצוות.", "This email isn't on the team list."), ""); render(); return; }
  try { S.inFocus = localStorage.getItem("mwpl.focus") === "__calls" ? "__calls" : null; } catch (_) {} // only the Follow-ups tab is remembered
  await Promise.all([loadAll(), loadMeta(), loadLocks(), loadRepPeople(), loadWhoPeople(), loadLost(), fn("act", { keycheck: true }).then((j) => { S.ownKey = j.own !== false; }, () => {})]);
  if (S.ownKey === false) showKeyGuide(false); // no own monday key yet: the guide covers the app until it's added
  const where = loadWhere();
  if (where && where.q) { S.q = where.q; $("q").value = where.q; }
  render();
  if (where) window.scrollTo(0, where.y || 0);
  if (was && S.leads.has(was)) {
    await openLead(was);
    if (where) { S.listY = where.y || 0; if (S.open === was) $("lead").scrollTop = where.ly || 0; }
  } else if (was) { try { localStorage.removeItem("mwpl.open"); } catch (_) {} }
  if (was && S.open !== was) { showList(); render(); if (where) window.scrollTo(0, where.y || 0); } // it couldn't open (gone, or someone else has it): the list
  sb.channel("leads-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, (p) => {
      if (p.eventType === "DELETE") { S.leads.delete(p.old.id); } else if (p.new) { S.leads.set(p.new.id, fromRow(p.new)); }
      draw();
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sync_meta" }, (p) => { S.metaAt = +p.new.at || 0; setSync(); })
    .on("postgres_changes", { event: "*", schema: "public", table: "lead_locks" }, (p) => {
      if (p.eventType === "DELETE") S.locks.delete(p.old.lead_id); else if (p.new) S.locks.set(p.new.lead_id, p.new);
      if (S.open && ((p.old && p.old.lead_id === S.open) || (p.new && p.new.lead_id !== S.open))) stillMine(); // another device may have opened a lead
      draw();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "lead_updates" }, (p) => {
      if (p.new && p.new.kind === "status") { lostRow(p.new); draw(); }
      if (p.new && p.new.lead_id === S.open && !S.hist.some((h) => h.id === p.new.id)) {
        S.hist.unshift(p.new); S.hist.sort((a, b) => b.at - a.at); renderHist();
      }
    })
    // after the phone wakes the app the live connection comes back; catch up a moment later so taps stay quick
    .subscribe((st) => { if (st === "SUBSCRIBED") { if (!S.subOnce) { S.subOnce = true; loadAll(); loadLocks(); } else setTimeout(() => { loadAll(); loadLocks(); }, 900); } });
  setInterval(draw, 30000); // expired locks turn back to normal
  setTimeout(() => sync(false), 1200);
  setInterval(() => {
    if (document.hidden) return;
    if (Date.now() - Math.max(S.syncAt, S.metaAt) > 55000 && !S.open) sync(false); else setSync();
  }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(() => { if (!document.hidden && Date.now() - Math.max(S.syncAt, S.metaAt) > 55000) sync(false); }, 1500); });
}

// where you were (list position, open lead and its scroll, search), saved whenever the app goes to the background,
// so coming back (even after the phone closed the page) lands in the same place (Jeinna, 25 Nov 2026)
function saveWhere() {
  if (!S.user) return;
  const w = { y: S.open ? (S.listY || 0) : window.scrollY, ly: S.open ? $("lead").scrollTop : 0, q: S.q, at: Date.now() };
  try { localStorage.setItem("mwpl.where", JSON.stringify(w)); } catch (_) {}
}
document.addEventListener("visibilitychange", () => { if (document.hidden) saveWhere(); });
window.addEventListener("pagehide", saveWhere);
function loadWhere() {
  try { const w = JSON.parse(localStorage.getItem("mwpl.where") || "null"); if (w && Date.now() - w.at < 6 * 3600e3) return w; } catch (_) {}
  return null;
}

render(); setSync();
const { data: { session } } = await sb.auth.getSession();
if (session && session.user) start(session.user);
else { $("signin").hidden = false; $("home").hidden = true; }
// a forgotten password is reset by Jeinna in Supabase (SQL), so there's no "forgot password" link (Jeinna, 25 Nov 2026)
sb.auth.onAuthStateChange((ev, s) => { if (ev === "SIGNED_IN" && s && !S.user) start(s.user); });
// the phone may clear a website's saved sign-in to free space; asking to keep it makes that much less likely
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (_) {}
