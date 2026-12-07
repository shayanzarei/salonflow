/**
 * Neutral trial/beta note used while BETA_MODE is on for admin-approved
 * tenants. Does not threaten lockout (BW-02).
 */

function escapeHtml(input: string) {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function trialBetaContinueEmail({ firstName }: { firstName: string }) {
  const safeFirst = escapeHtml(firstName || "there");
  const subject = "You're on the SoloHub free beta";
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;">
      <tr><td>
        <p style="margin:0 0 12px;font-size:18px;font-weight:700;">You're on the free beta, ${safeFirst}</p>
        <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#475569;">
          Your 14-day trial window has passed, but because your booking site is approved you keep full access during the SoloHub private beta. No action needed.
        </p>
        <p style="margin:0;font-size:13px;line-height:1.6;color:#64748b;">
          We will let you know before paid plans open.
        </p>
      </td></tr>
    </table>
  </td></tr></table>
</body>
</html>`;
  return { subject, html };
}
