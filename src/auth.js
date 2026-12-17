import { createHmac, timingSafeEqual } from "node:crypto";

const PASSWORD = process.env.AUTH_PASSWORD;
if (!PASSWORD) throw new Error("Set AUTH_PASSWORD");
const MAX_AGE = 7 * 24 * 60 * 60; // seconds

const sign = (v) => createHmac("sha256", PASSWORD).update(v).digest("hex");
const same = (a, b) => timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));

export function isAuthed(req) {
	const m = /(?:^|;\s*)smd=(\d+)\.([a-f0-9]{64})/.exec(req.headers.cookie || "");
	return !!m && Number(m[1]) > Date.now() && same(m[2], sign(m[1]));
}

const page = `<!doctype html><meta name="viewport" content="width=device-width">
<title>Classes</title><form method="post" action="/login">
<input type="password" name="password" autofocus required> <button>Enter</button></form>`;

// Returns true if it already answered the request
export function gate(req, res) {
	if (req.method === "POST" && req.url === "/login") {
		let body = "";
		req.on("data", (chunk) => {
			body += chunk;
			if (body.length > 1000) req.destroy();
		});
		req.on("end", () => {
			const given = new URLSearchParams(body).get("password") || "";
			if (same(given, PASSWORD)) {
				const exp = String(Date.now() + MAX_AGE * 1000);
				res.setHeader("Set-Cookie", `smd=${exp}.${sign(exp)}; Max-Age=${MAX_AGE}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned`);
			}
			res.writeHead(303, { Location: "/" }).end();
		});
		return true;
	}
	if (isAuthed(req)) return false;
	res.writeHead(401, { "Content-Type": "text/html" }).end(page);
	return true;
}