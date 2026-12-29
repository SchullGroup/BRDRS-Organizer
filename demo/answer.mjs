// What the pretend BRDRS server says. Shared by the practice server (on a computer) and the demo build (in the browser).
// Sample answers look like { "GET /vendor/branches": [...], "GET /vendor/bookings/:id": ({ params, query, body, headers }) => ({...}) }
const tokens = { token: "practice", accessToken: "practice", refreshToken: "practice" };
const people = {
  vendor: { id: "u-vendor", firstName: "Tomi", lastName: "Bello", email: "tomi@example.com", mustChangePassword: false },
  organizer: { id: "u-organizer", firstName: "Zainab", lastName: "Musa", email: "zainab@example.com", photoUrl: null, hasTransactionPin: true },
  admin: { id: "u-admin", firstName: "Kemi", lastName: "Ade", email: "kemi@example.com", role: "SUPER_ADMIN", isEmailVerified: true },
};

function match(table, method, url) {
  const parts = url.split("/");
  for (const [key, value] of Object.entries(table)) {
    const [m, pattern] = key.split(" "), want = pattern.split("/");
    if (m !== method || want.length !== parts.length) continue;
    const params = {};
    if (want.every((w, i) => (w.startsWith(":") ? ((params[w.slice(1)] = decodeURIComponent(parts[i])), true) : w === parts[i]))) return { value, params };
  }
  return null;
}

/** Uploads: the same three steps as the real service, with nowhere for the file to go. */
function upload(route, body, home) {
  const id = `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  if (route.endsWith("/initialize")) return { status: true, fileId: id, fileKey: `demo/${id}-${body.name ?? "file"}` };
  if (route.endsWith("/presigned-url")) return { status: true, parts: Array.from({ length: Number(body.parts) || 1 }, (_, i) => ({ PartNumber: i + 1, signedUrl: `${home}/part/${i + 1}?key=${encodeURIComponent(body.filePath ?? "")}` })) };
  if (route.endsWith("/finalize")) return { status: true, data: { Location: `${home}/file?key=${encodeURIComponent(body.fileKey ?? "")}` } };
  return { status: true };
}

/** Always returns { status, body }. `missed` is set when a page asked for something with no sample. */
export function answer(app, table, { method, route, query = {}, body = {}, headers = {}, home = "" }) {
  const ok = (data) => ({ status: 200, body: { success: true, message: "OK", data } });
  if (app === "upload") return { status: 200, body: upload(route, body, home) };
  if (/\/auth\/(login|register|refresh|refresh-token)$/.test(route)) return ok({ user: people[app], ...tokens });
  if (route === "/profile") return { status: 200, body: people[app] };
  const hit = match(table, method, route);
  if (hit) {
    let data;
    try { data = typeof hit.value === "function" ? hit.value({ params: hit.params, query, body, headers }) : hit.value; }
    catch (error) { console.error(method, route, error); return { status: 404, body: { success: false, message: "We can’t find that. It may have been removed." } }; } // usually an address for something that isn't in the samples
    return data?.$raw !== undefined ? { status: 200, body: data.$raw } : ok(data); // { $raw: … } skips the { success, message, data } wrapper. A $raw string is sent as a file, such as a CSV.
  }
  if (method !== "GET") return ok({ id: `new-${Date.now()}`, ...body });
  return { status: 404, body: { success: false, message: "There is no sample data for this yet." }, missed: `${app}: GET ${route}` };
}
