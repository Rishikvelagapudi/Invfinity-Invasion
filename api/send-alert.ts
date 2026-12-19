import nodemailer from 'nodemailer';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Type'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { to, subject, text, workbenchUrl, caseId, priorityLevel, storyboardBase64 } = req.body || {};

  if (!to || !subject || !text) {
    return res.status(400).json({ error: 'Missing required email fields (to, subject, text).' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(String(to).trim())) {
    return res.status(400).json({ error: 'Please provide a valid recipient email address.' });
  }

  const safeUrl = workbenchUrl ? String(workbenchUrl).replace(/"/g, '&quot;') : '';
  const htmlBody = `
    <div style="font-family:Inter,Arial,sans-serif;background:#020d07;color:#e9f6c8;padding:24px;border-radius:12px;border:1px solid #10b981;">
      <h2 style="margin:0 0 8px;color:#31d6b4;">Response Innovator — Incident Alert</h2>
      <p style="margin:0 0 16px;font-size:13px;color:#a7f3d0;">
        Case ID: <strong>${caseId || 'N/A'}</strong> &nbsp;|&nbsp; Priority: <strong>${priorityLevel || 'N/A'}</strong>
      </p>
      <pre style="white-space:pre-wrap;font-family:inherit;background:#04140c;padding:16px;border-radius:8px;border:1px solid rgba(49,214,180,0.3);color:#ecfdf5;font-size:14px;line-height:1.5;">${String(text).replace(/</g, '&lt;')}</pre>
      ${safeUrl ? `<p style="margin-top:20px;"><a href="${safeUrl}" style="display:inline-block;background:#10b981;color:#020d07;font-weight:bold;padding:12px 20px;border-radius:999px;text-decoration:none;">Open Evidence Workbench &rarr;</a></p>` : ''}
    </div>
  `;

  // Option 1: Gmail SMTP (using GMAIL_USER + 16-char Google App Password)
  const gmailUser = process.env.GMAIL_USER;
  const gmailAppPassword = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  if (
    gmailUser &&
    gmailAppPassword &&
    gmailAppPassword !== 'YOUR_16_CHAR_APP_PASSWORD'
  ) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: gmailUser,
          pass: gmailAppPassword,
        },
      });

      const attachments =
        storyboardBase64 && typeof storyboardBase64 === 'string'
          ? [
              {
                filename: `evidence-${caseId || 'clip'}.jpg`,
                content: Buffer.from(storyboardBase64, 'base64'),
                contentType: 'image/jpeg',
              },
            ]
          : undefined;

      const info = await transporter.sendMail({
        from: `"Response Innovator" <${gmailUser}>`,
        to: String(to).trim(),
        subject: String(subject),
        text: String(text),
        html: htmlBody,
        attachments,
      });

      return res.status(200).json({
        sent: true,
        configured: true,
        provider: 'gmail',
        id: info.messageId,
      });
    } catch (err: any) {
      return res.status(500).json({
        sent: false,
        configured: true,
        provider: 'gmail',
        error: err?.message || 'Gmail SMTP failed to send email.',
      });
    }
  }

  // Option 2: Resend API
  const resendKey = process.env.RESEND_API_KEY;
  const fromAddress = process.env.ALERT_FROM_EMAIL || 'Response Innovator <onboarding@resend.dev>';

  if (!resendKey || resendKey === 'MY_RESEND_API_KEY') {
    return res.status(200).json({
      sent: false,
      configured: false,
      reason:
        'Direct email sending is not configured yet. Add GMAIL_USER + GMAIL_APP_PASSWORD (from https://myaccount.google.com/apppasswords) or RESEND_API_KEY to .env (and Vercel Environment Variables), then restart the server.',
    });
  }

  try {
    const payload: any = {
      from: fromAddress,
      to: [String(to).trim()],
      subject: String(subject),
      text: String(text),
      html: htmlBody,
    };

    if (storyboardBase64 && typeof storyboardBase64 === 'string') {
      payload.attachments = [
        {
          filename: `evidence-${caseId || 'clip'}.jpg`,
          content: storyboardBase64,
        },
      ];
    }

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return res.status(resp.status).json({
        sent: false,
        configured: true,
        provider: 'resend',
        error: data?.message || `Email provider error (${resp.status})`,
      });
    }

    return res.status(200).json({
      sent: true,
      configured: true,
      provider: 'resend',
      id: data?.id,
    });
  } catch (err: any) {
    return res.status(500).json({
      sent: false,
      configured: true,
      provider: 'resend',
      error: err?.message || 'Unexpected error while sending email alert.',
    });
  }
}
