const escape = value => String(value).replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]))

export function brandedHtml(subject, text) {
  return `<!doctype html><html><body style="margin:0;background:#f2f6f3;font-family:Arial,sans-serif;color:#173b2d">
  <table role="presentation" style="max-width:560px;width:100%;margin:24px auto;background:white;border-collapse:collapse">
    <tr><td style="background:#12543b;color:white;padding:24px;font-size:22px;font-weight:bold">AgroAssist</td></tr>
    <tr><td style="padding:24px"><h1 style="font-size:20px;margin:0 0 18px">${escape(subject)}</h1>
    <div style="font-size:16px;line-height:1.6;white-space:pre-wrap">${escape(text)}</div></td></tr>
  </table></body></html>`
}
