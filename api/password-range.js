// Only a five-character prefix enters this endpoint. Never log the request body.
import { readRaw } from "../server/paystack.js";

export const config = { api: { bodyParser: false } };

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") return response.status(405).end();
  let prefix;
  try {
    prefix = (await readRaw(request)).toString("utf8");
  } catch {
    return response.status(400).end();
  }
  if (!/^[A-F0-9]{5}$/.test(prefix)) return response.status(400).end();
  try {
    const result = await fetch("https://api.pwnedpasswords.com/range/" + prefix, {
      headers: { "Add-Padding": "true", "User-Agent": "Survive9ja-Password-Check" },
      signal: AbortSignal.timeout(6000),
    });
    if (!result.ok) return response.status(503).end();
    const lines = (await result.text()).trim().split(/\r?\n/);
    if (!lines.every(line => /^[0-9A-F]{35}:\d+$/.test(line)))
      return response.status(503).end();
    response.setHeader("Content-Type", "text/plain; charset=utf-8");
    return response.status(200).end(lines.join("\n"));
  } catch {
    return response.status(503).end();
  }
}
