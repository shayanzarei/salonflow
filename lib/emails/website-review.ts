/**
 * Owner emails for the website approval workflow (BILL-01).
 * Layout matches the existing SoloHub HTML email pattern so EMAIL_MODE=log
 * writes readable files under tmp/outbox.
 */

import type { Locale } from "@/lib/i18n/translations";

function escapeHtml(input: string) {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function baseLayout(lang: Locale, preheader: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>SoloHub</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FCFF;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="background-color:#F8FCFF;">
  <tr>
    <td align="center" style="padding:40px 16px;">
      <table width="600" cellpadding="0" cellspacing="0" border="0" role="presentation" style="max-width:600px;width:100%;">
        <tr>
          <td style="background:linear-gradient(135deg,#7C3AED 0%,#6D28D9 100%);border-radius:16px 16px 0 0;padding:32px;text-align:center;">
            <p style="margin:0;font-size:18px;font-weight:800;color:#ffffff;font-family:Inter,Arial,Helvetica,sans-serif;letter-spacing:-0.01em;">SoloHub</p>
          </td>
        </tr>
        <tr>
          <td style="background:#ffffff;padding:36px 32px 32px;border-left:1px solid #E2E8F0;border-right:1px solid #E2E8F0;">
            ${body}
          </td>
        </tr>
        <tr>
          <td style="background:#F8FAFC;border:1px solid #E2E8F0;border-top:none;border-radius:0 0 16px 16px;padding:20px 32px;" align="center">
            <p style="margin:0;font-size:11px;color:#94A3B8;font-family:Inter,Arial,Helvetica,sans-serif;">SoloHub · hello@solohub.nl</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function ctaButton(href: string, label: string): string {
  const safeHref = escapeHtml(href);
  return `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:24px 0 8px;">
      <tr>
        <td align="center">
          <table cellpadding="0" cellspacing="0" border="0" role="presentation">
            <tr>
              <td style="border-radius:12px;background:linear-gradient(135deg,#7C3AED 0%,#6D28D9 100%);">
                <a href="${safeHref}" style="display:block;padding:14px 36px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;font-family:Inter,Arial,Helvetica,sans-serif;white-space:nowrap;border-radius:12px;">
                  ${escapeHtml(label)}
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>`;
}

export function websiteInReviewEmail({
  firstName,
  locale,
}: {
  firstName: string;
  locale: Locale;
}) {
  const safeFirst = escapeHtml(firstName || (locale === "nl" ? "daar" : "there"));

  if (locale === "nl") {
    const subject = "Je website is in review";
    const body = `
      <h1 style="margin:0 0 10px;font-size:24px;font-weight:800;color:#0F172A;font-family:Inter,Arial,Helvetica,sans-serif;line-height:1.25;">
        Je site is in review, ${safeFirst}
      </h1>
      <p style="margin:0;font-size:15px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
        We hebben je boekingswebsite ontvangen. We reageren meestal binnen 1 werkdag.
      </p>`;
    return {
      subject,
      html: baseLayout("nl", "Je site is in review — meestal binnen 1 werkdag antwoord.", body),
    };
  }

  const subject = "Your site is in review";
  const body = `
    <h1 style="margin:0 0 10px;font-size:24px;font-weight:800;color:#0F172A;font-family:Inter,Arial,Helvetica,sans-serif;line-height:1.25;">
      Your site is in review, ${safeFirst}
    </h1>
    <p style="margin:0;font-size:15px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
      We received your booking website. We usually respond within 1 working day.
    </p>`;
  return {
    subject,
    html: baseLayout("en", "Your site is in review — we usually respond within 1 working day.", body),
  };
}

export function websiteApprovedEmail({
  firstName,
  publicUrl,
  locale,
}: {
  firstName: string;
  publicUrl: string;
  locale: Locale;
}) {
  const safeFirst = escapeHtml(firstName || (locale === "nl" ? "daar" : "there"));
  const safeUrl = escapeHtml(publicUrl);

  if (locale === "nl") {
    const subject = "Je website is live";
    const body = `
      <h1 style="margin:0 0 10px;font-size:24px;font-weight:800;color:#0F172A;font-family:Inter,Arial,Helvetica,sans-serif;line-height:1.25;">
        Je website is live, ${safeFirst}
      </h1>
      <p style="margin:0 0 12px;font-size:15px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
        Klanten kunnen nu online boeken via:
      </p>
      <p style="margin:0 0 16px;font-size:15px;font-family:Inter,Arial,Helvetica,sans-serif;">
        <a href="${safeUrl}" style="color:#7C3AED;font-weight:700;">${safeUrl}</a>
      </p>
      <p style="margin:0;font-size:14px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
        Tip: deel deze link in je Instagram-bio, WhatsApp-status en Google Bedrijfsprofiel zodat klanten je makkelijk vinden.
      </p>
      ${ctaButton(publicUrl, "Bekijk je site")}`;
    return {
      subject,
      html: baseLayout("nl", "Je website is live — deel de link met klanten.", body),
    };
  }

  const subject = "Your website is live";
  const body = `
    <h1 style="margin:0 0 10px;font-size:24px;font-weight:800;color:#0F172A;font-family:Inter,Arial,Helvetica,sans-serif;line-height:1.25;">
      Your website is live, ${safeFirst}
    </h1>
    <p style="margin:0 0 12px;font-size:15px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
      Customers can book online at:
    </p>
    <p style="margin:0 0 16px;font-size:15px;font-family:Inter,Arial,Helvetica,sans-serif;">
      <a href="${safeUrl}" style="color:#7C3AED;font-weight:700;">${safeUrl}</a>
    </p>
    <p style="margin:0;font-size:14px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
      Tip: share this link in your Instagram bio, WhatsApp status, and Google Business Profile so customers can find you easily.
    </p>
    ${ctaButton(publicUrl, "View your site")}`;
  return {
    subject,
    html: baseLayout("en", "Your website is live — share the link with customers.", body),
  };
}

export function websiteRejectedEmail({
  firstName,
  note,
  dashboardUrl,
  locale,
}: {
  firstName: string;
  note: string;
  dashboardUrl: string;
  locale: Locale;
}) {
  const safeFirst = escapeHtml(firstName || (locale === "nl" ? "daar" : "there"));
  const safeNote = escapeHtml(note).replaceAll("\n", "<br/>");

  if (locale === "nl") {
    const subject = "Je website heeft nog aanpassingen nodig";
    const body = `
      <h1 style="margin:0 0 10px;font-size:24px;font-weight:800;color:#0F172A;font-family:Inter,Arial,Helvetica,sans-serif;line-height:1.25;">
        Nog even terug naar concept, ${safeFirst}
      </h1>
      <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
        We hebben je site teruggezet naar concept. Dit is de feedback van het review:
      </p>
      <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin-bottom:20px;">
        <tr>
          <td style="background:#FFF7ED;border:1px solid #FED7AA;border-left:4px solid #F97316;border-radius:0 12px 12px 0;padding:16px 20px;">
            <p style="margin:0;font-size:14px;color:#7C2D12;font-family:Inter,Arial,Helvetica,sans-serif;line-height:1.6;">${safeNote}</p>
          </td>
        </tr>
      </table>
      <p style="margin:0;font-size:15px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
        Pas dit aan in je dashboard en dien opnieuw in.
      </p>
      ${ctaButton(dashboardUrl, "Open dashboard")}`;
    return {
      subject,
      html: baseLayout("nl", "Je website is teruggezet naar concept — bekijk de feedback.", body),
    };
  }

  const subject = "Your website needs a few changes";
  const body = `
    <h1 style="margin:0 0 10px;font-size:24px;font-weight:800;color:#0F172A;font-family:Inter,Arial,Helvetica,sans-serif;line-height:1.25;">
      Back to draft for a moment, ${safeFirst}
    </h1>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
      We moved your site back to draft. Here is the review feedback:
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin-bottom:20px;">
      <tr>
        <td style="background:#FFF7ED;border:1px solid #FED7AA;border-left:4px solid #F97316;border-radius:0 12px 12px 0;padding:16px 20px;">
          <p style="margin:0;font-size:14px;color:#7C2D12;font-family:Inter,Arial,Helvetica,sans-serif;line-height:1.6;">${safeNote}</p>
        </td>
      </tr>
    </table>
    <p style="margin:0;font-size:15px;color:#475569;line-height:1.7;font-family:Inter,Arial,Helvetica,sans-serif;">
      Update this in your dashboard and submit again.
    </p>
    ${ctaButton(dashboardUrl, "Open dashboard")}`;
  return {
    subject,
    html: baseLayout("en", "Your website was moved back to draft — see the feedback.", body),
  };
}
