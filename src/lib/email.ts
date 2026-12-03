import "server-only";

export type Email = {
  to: { email: string; name?: string }[];
  subject: string;
  text: string;
  html: string;
};

/**
 * Sends an email. Production uses Resend (RESEND_API_KEY + EMAIL_FROM).
 * Local development posts to the Supabase Mailpit inbox (MAILPIT_URL) instead,
 * so nothing real goes out. With neither set, it only logs.
 * Never throws: a failed notification shouldn't fail the save that triggered it.
 */
export async function sendEmail(email: Email): Promise<boolean> {
  try {
    if (process.env.RESEND_API_KEY) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: email.to.map((t) => t.email),
          subject: email.subject,
          text: email.text,
          html: email.html,
        }),
      });
      if (!res.ok) console.error("Resend rejected email", res.status, await res.text());
      return res.ok;
    }

    if (process.env.MAILPIT_URL) {
      const res = await fetch(`${process.env.MAILPIT_URL}/api/v1/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          From: { Email: "jobs@ohi.local", Name: "OHI Work Orders" },
          To: email.to.map((t) => ({ Email: t.email, Name: t.name ?? "" })),
          Subject: email.subject,
          Text: email.text,
          HTML: email.html,
        }),
      });
      if (!res.ok) console.error("Mailpit rejected email", res.status);
      return res.ok;
    }

    console.info("[email not configured]", email.subject, email.to.map((t) => t.email).join(", "));
    return false;
  } catch (error) {
    console.error("Email failed", error);
    return false;
  }
}

/** Escapes text for use inside an HTML email. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** The app's public address, for links in emails. */
export function appUrl(path = ""): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}
