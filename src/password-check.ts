export async function checkNewPassword(password: string) {
  if (password.length < 12) throw Error("Use at least 12 characters.");
  // SHA-1 is the lookup format specified by Pwned Passwords, never a stored credential.
  const bytes = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
  const hash = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("").toUpperCase();
  const response = await fetch("/api/password-range", {
    method: "POST", body: hash.slice(0, 5), credentials: "omit",
    signal: AbortSignal.timeout(10000),
  });
  const lines = (await response.text()).trim().split(/\r?\n/);
  if (!response.ok || !lines.every(line => /^[0-9A-F]{35}:\d+$/.test(line)))
    throw Error("We couldn’t check your password safety. Please try again shortly.");
  if (lines.some(line => line.startsWith(hash.slice(5) + ":") && Number(line.slice(36)) > 0))
    throw Error("This password appears in a known data breach. Choose a different, unique password.");
}
