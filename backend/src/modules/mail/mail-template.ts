/** Escapes text placed inside HTML email bodies. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface NotificationEmailInput {
  recipientName: string;
  title: string;
  body: string;
  /** Absolute URL of the page that shows the item; omitted when there is none. */
  actionUrl: string | null;
  actionLabel: string;
  /** Extra line under the body, e.g. "File PDF hóa đơn được đính kèm." */
  note?: string;
}

/**
 * One layout for every notification email: table-based with inline styles because
 * Gmail and Outlook ignore <style> blocks and most modern CSS.
 */
export function renderNotificationEmail(input: NotificationEmailInput): { text: string; html: string } {
  const text = [
    `Chào ${input.recipientName},`,
    '',
    input.title,
    input.body,
    input.note ?? '',
    input.actionUrl !== null ? `${input.actionLabel}: ${input.actionUrl}` : '',
    '',
    'PLtro - Quản lý nhà trọ',
    'Email tự động, vui lòng không trả lời.',
  ]
    .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
    .join('\n');

  const button =
    input.actionUrl !== null
      ? `<tr><td style="padding:8px 32px 28px">
           <a href="${escapeHtml(input.actionUrl)}" style="display:inline-block;padding:12px 24px;background:#0e6e5c;color:#ffffff;border-radius:999px;font-weight:600;text-decoration:none;font-size:14px">${escapeHtml(input.actionLabel)}</a>
         </td></tr>`
      : '';
  const note =
    input.note !== undefined
      ? `<tr><td style="padding:0 32px 16px;color:#5b6573;font-size:13px">${escapeHtml(input.note)}</td></tr>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="vi">
<body style="margin:0;padding:0;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#1c2430">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7f9;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e6eb;border-radius:16px">
        <tr><td style="padding:24px 32px 0;font-size:20px;font-weight:700;color:#0e6e5c">PLtro</td></tr>
        <tr><td style="padding:20px 32px 4px;font-size:14px;color:#5b6573">Chào ${escapeHtml(input.recipientName)},</td></tr>
        <tr><td style="padding:4px 32px 8px;font-size:18px;font-weight:700;line-height:1.4">${escapeHtml(input.title)}</td></tr>
        <tr><td style="padding:0 32px 16px;font-size:15px;line-height:1.6">${escapeHtml(input.body)}</td></tr>
        ${note}
        ${button}
      </table>
      <p style="max-width:560px;margin:16px auto 0;font-size:12px;color:#8a94a3;text-align:center">
        Email tự động từ PLtro, vui lòng không trả lời. Bạn nhận email này vì có tài khoản trên PLtro.
      </p>
    </td></tr>
  </table>
</body>
</html>`;

  return { text, html };
}
