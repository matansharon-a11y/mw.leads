// MWP Leads · Contacts tab. Reads monday's Contact List and saves the call log back to it.
// Nothing is stored in Supabase: monday stays the only copy, so no database change is needed.
// Reading uses the shared sync token. Saving uses the person's own monday token, exactly like `act`.
// It never sends a message to a client: it writes a note, the Call status and the Call date, nothing else.
import { admin, cors, json, monday, MondayError, ownToken, serve, teamMember } from "../_shared/common.ts";
import { noteHtml, unsign, utcToIsrael } from "../_shared/signals.js";

const BOARD = "5101269283";
const C = {
  order: "numeric_mmajxxfx", group: "color_mmajywsp", pot: "color_mmaj97d6", status: "color_mmajg7nr", date: "date_mmajqn81",
  week: "date_mmaj3sq5", done: "long_text_mmajhky3", talk: "long_text_mmajdpkx", phone: "phone_mm5mysp", interest: "dropdown_mm5rq64g",
  notes: "long_text_mm5mtfrr", booking: "color_mm8ghjmy", lang: "color_mm691z46", tours: "lookup_mm9gcprs", past: "lookup_mm5r5ve0",
};
// what a person can choose after a call. The other statuses (Lost lead, No phone, Team or test...) are set in monday only
const RESULTS = ["No answer", "Call back", "Talked", "Interested", "Registered", "Not relevant", "Do not call"];
const FIELDS = `cursor items { id name column_values(ids: ${JSON.stringify(Object.values(C))}) { id text ... on MirrorValue { display_value } } }`;

function row(it: any) {
  const v: Record<string, string> = {};
  for (const c of it.column_values || []) v[c.id] = String(c.display_value || c.text || "").trim();
  const o: Record<string, unknown> = { id: String(it.id), name: it.name };
  for (const [k, id] of Object.entries(C)) if (v[id]) o[k] = k === "order" ? Number(v[id]) : v[id].slice(0, 1500);
  return o;
}

async function onBoard(id: string) {
  const d = await monday(`query ($i: [ID!]) { items(ids: $i) { id board { id } } }`, { i: [id] });
  return String(d?.items?.[0]?.board?.id || "") === BOARD;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const db = admin();
  const me = await teamMember(req, db);
  if (!me) return json({ error: "not_team" }, 403);
  const b = await req.json().catch(() => ({}));

  try {
    if (b.op === "list") {
      const out: unknown[] = [];
      let p = (await monday(`query { boards(ids: [${BOARD}]) { items_page(limit: 500) { ${FIELDS} } } }`)).boards[0].items_page;
      out.push(...p.items.map(row));
      for (let n = 0; p.cursor && n < 20; n++) {
        p = (await monday(`query ($c: String!) { next_items_page(limit: 500, cursor: $c) { ${FIELDS} } }`, { c: p.cursor })).next_items_page;
        out.push(...p.items.map(row));
      }
      return json({ ok: true, at: Date.now(), contacts: out });
    }

    const id = String(b.id || "");
    if (!/^\d+$/.test(id)) return json({ error: "bad_id" }, 400);
    if (!(await onBoard(id))) return json({ error: "not_found" }, 404);

    if (b.op === "log") {
      const d = await monday(`query ($i: [ID!]) { items(ids: $i) { updates(limit: 50) { id text_body created_at creator { name } } } }`, { i: [id] });
      const log = (d.items[0].updates || []).map((u: any) => {
        const t = String(u.text_body || "").trim();
        const m = t.match(/— ([^\n—·]{1,40}?)\s*(?:·[^\n—]{0,40})?\s*$/); // the signature names the real person
        return { id: String(u.id), text: unsign(t).slice(0, 3000), by: m ? m[1].trim() : (u.creator && u.creator.name) || "", at: Date.parse(u.created_at) || 0 };
      });
      return json({ ok: true, log });
    }

    if (b.op === "save") {
      const result: string | null = b.result ? String(b.result) : null;
      const note = String(b.note || "").trim().slice(0, 5000);
      if (result && !RESULTS.includes(result)) return json({ error: "bad_result" }, 400);
      if (!result && !note) return json({ error: "note_required" }, 400);
      const own = !!ownToken(me.email);
      const as = !own && me.shared_monday ? undefined : me.email;
      const now = Date.now(), today = utcToIsrael(now).date;
      const text = [result, note].filter(Boolean).join("\n");
      // the note first: if monday refuses it, nothing was changed
      const u = await monday(`mutation ($i: ID!, $b: String!) { create_update(item_id: $i, body: $b) { id } }`, { i: id, b: noteHtml(text, me.name, now) }, as);
      const entry = { id: String(u?.create_update?.id || now), text, by: me.name, at: now };
      if (result) {
        const cols: Record<string, unknown> = { [C.status]: { label: result }, [C.date]: { date: today } };
        try {
          await monday(`mutation ($b: ID!, $i: ID!, $v: JSON!) { change_multiple_column_values(board_id: $b, item_id: $i, column_values: $v) { id } }`, { b: BOARD, i: id, v: JSON.stringify(cols) }, as);
        } catch (e) {
          return json({ ok: false, code: "half_saved", message: String((e as Error).message), entry }, 502);
        }
      }
      return json({ ok: true, entry, fields: result ? { status: result, date: today } : {} });
    }
    return json({ error: "bad_op" }, 400);
  } catch (e) {
    const code = e instanceof MondayError ? e.code : "error";
    return json({ ok: false, code, message: String((e as Error).message) }, code === "no_token" ? 503 : 502);
  }
});
