import "server-only";

/**
 * Email alerts through Resend. Off unless both RESEND_API_KEY and ALERT_EMAIL
 * are set; a failed send is logged and dropped, never surfaced to a visitor.
 */
export async function sendAlert(subject: string, text: string): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL;
  if (!key || !to) return;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: process.env.ALERT_FROM ?? "glyn.dev <alerts@glyn.dev>",
        to: [to],
        subject,
        text,
      }),
    });
    if (!response.ok) console.error("alert failed", response.status, await response.text());
  } catch (error) {
    console.error("alert failed", error);
  }
}
