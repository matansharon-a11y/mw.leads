// MWP Leads · the old Contacts function, turned off 1 Jan 2027 (Matan). Contacts live in the Operating System: https://ops.mw.photography
// It reads and saves nothing: every request gets 410, except the browser's own OPTIONS check. The old code is in the Git history.

// the pages that may read the answer: the team's own addresses
const PAGES = ["https://matansharon-a11y.github.io", "https://leads.mw.photography", "https://ops.mw.photography"];

Deno.serve((req) => {
  const from = (req.headers.get("origin") || "").replace(/\/+$/, "");
  const headers = {
    "Access-Control-Allow-Origin": PAGES.includes(from) ? from : PAGES[0],
    "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  return new Response(JSON.stringify({ error: "Contacts moved to ops.mw.photography" }), {
    status: 410,
    headers: { ...headers, "Content-Type": "application/json" },
  });
});
