'use strict';

const BRAND_CONFIG = Object.freeze({
  dewskill: {
    brand: 'dewskill',
    name: 'GiaSuTinHoc24h',
    fromName: 'GiaSuTinHoc24h',
    subjectPrefix: '[GiaSuTinHoc24h]',
    heroImage: 'dewskill-otp-hero.png',
    waveImage: 'dewskill-otp-wave.png',
    copyIcon: 'icon-copy-dew.png',
    clockIcon: 'icon-clock-dew.png',
    cardBorder: '#BAE6FD',
    headingColor: '#0F2B5B',
    brandHighlight: '#1D63D8',
    otpBg: '#E6F0FF',
    otpBorder: '#BFDBFE',
    otpText: '#1D5ED6',
    copyChipBg: '#FFFFFF',
    copyChipBorder: '#93C5FD',
    copyChipText: '#1D5ED6',
    signatureTeam: 'Đội ngũ GiaSuTinHoc24h',
  },
  center: {
    brand: 'center',
    name: 'Thắng Tin Học',
    fromName: 'Thắng Tin Học',
    subjectPrefix: '[Thắng Tin Học]',
    heroImage: 'center-otp-hero.png',
    waveImage: 'center-otp-wave.png',
    copyIcon: 'icon-copy-center.png',
    clockIcon: 'icon-clock-center.png',
    cardBorder: '#FECACA',
    headingColor: '#DC2626',
    brandHighlight: '#DC2626',
    otpBg: '#FDECEC',
    otpBorder: '#FECACA',
    otpText: '#DC2626',
    copyChipBg: '#FFFFFF',
    copyChipBorder: '#FCA5A5',
    copyChipText: '#DC2626',
    signatureTeam: 'Thắng Tin Học Team',
  },
});

function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveEmailPublicOrigin() {
  const candidates = [
    process.env.EMAIL_PUBLIC_ORIGIN,
    process.env.OAUTH_PUBLIC_ORIGIN,
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
  ];
  for (const raw of candidates) {
    const trimmed = String(raw || '').trim().replace(/\/+$/, '');
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
  }
  return 'https://dashboard.giasutinhoc24h.com';
}

function buildEmailAssetUrl(filename) {
  return `${resolveEmailPublicOrigin()}/api/public/email-assets/${encodeURIComponent(String(filename || ''))}`;
}

function resolveEmailBrand({ user = null, role = '', brandHint = '' } = {}) {
  if (String(brandHint || '').toLowerCase() === 'dewskill') return 'dewskill';
  if (String(brandHint || '').toLowerCase() === 'center') return 'center';

  const normalizedRole = String(role || user?.role || '').toLowerCase();
  if (normalizedRole === 'student') {
    const accountType = String(user?.accountType || '').toLowerCase();
    if (accountType === 'dewskill' || user?.freePortal === true) {
      return 'dewskill';
    }
  }
  return 'center';
}

function getBrandMeta(brand) {
  return brand === 'dewskill' ? BRAND_CONFIG.dewskill : BRAND_CONFIG.center;
}

function buildOtpEmailPayload({
  brand = 'center',
  recipientName = 'bạn',
  introHtml = '',
  otp = '',
  expiryMinutes = 5,
  securityNotice = 'Vui lòng không chia sẻ mã OTP này với bất kỳ ai để đảm bảo an toàn tài khoản của bạn.',
  subject = '',
  text = '',
} = {}) {
  const meta = getBrandMeta(brand);
  const heroUrl = buildEmailAssetUrl(meta.heroImage);
  const waveUrl = buildEmailAssetUrl(meta.waveImage);
  const copyIconUrl = buildEmailAssetUrl(meta.copyIcon);
  const clockIconUrl = buildEmailAssetUrl(meta.clockIcon);

  const rawName = String(recipientName || '').trim();
  const greetingText = rawName && rawName.toLowerCase() !== 'bạn'
    ? `Xin chào ${rawName}!`
    : 'Xin chào bạn!';
  const cleanOtp = String(otp || '').replace(/\s+/g, '');
  const safeMinutes = Math.max(1, Number(expiryMinutes) || 5);
  const resolvedIntroHtml = introHtml || (
    `Mã OTP xác thực tài khoản <strong style="color:${meta.brandHighlight};">${escapeHtml(meta.name)}</strong> của bạn là:`
  );

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(subject || greetingText)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1.5px solid ${meta.cardBorder};box-shadow:0 12px 32px rgba(15,23,42,0.07);">
          <tr>
            <td style="padding:0;line-height:0;background-color:#FFFFFF;">
              <img src="${heroUrl}" alt="${escapeHtml(meta.name)}" width="520" style="display:block;width:100%;max-width:520px;height:auto;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:6px 28px 18px 28px;background-color:#FFFFFF;">
              <h1 style="margin:0 0 8px 0;font-size:24px;line-height:1.3;font-weight:800;color:${meta.headingColor};letter-spacing:-0.2px;">
                ${escapeHtml(greetingText)}
              </h1>
              <p style="margin:0 0 18px 0;font-size:15px;line-height:1.55;color:#1E293B;font-weight:500;">
                ${resolvedIntroHtml}
              </p>

              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;">
                <tr>
                  <td align="center" style="background-color:${meta.otpBg};border:1px solid ${meta.otpBorder};border-radius:16px;padding:16px 36px;min-width:240px;">
                    <div style="font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:38px;line-height:1.15;font-weight:900;letter-spacing:5px;color:${meta.otpText};user-select:all;-webkit-user-select:all;">
                      ${escapeHtml(cleanOtp)}
                    </div>
                  </td>
                </tr>
              </table>

              <div style="margin-top:12px;user-select:none;-webkit-user-select:none;">
                <span style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:${meta.copyChipBg};border:1px solid ${meta.copyChipBorder};">
                  <img src="${copyIconUrl}" width="14" height="14" alt="" style="display:inline-block;vertical-align:middle;margin-right:6px;border:0;" /><span style="display:inline-block;vertical-align:middle;font-size:12px;font-weight:700;color:${meta.copyChipText};">Sao chép mã · Nhấp đúp hoặc giữ dãy số ở trên</span>
                </span>
              </div>

              <div style="margin-top:16px;text-align:center;">
                <img src="${clockIconUrl}" width="16" height="16" alt="" style="display:inline-block;vertical-align:middle;margin-right:6px;border:0;" /><span style="display:inline-block;vertical-align:middle;font-size:13.5px;font-weight:500;color:#475569;">Mã có hiệu lực trong <strong style="color:${meta.brandHighlight};">${safeMinutes} phút</strong></span>
              </div>

              <div style="margin:20px 8px 16px 8px;height:1px;line-height:1px;font-size:1px;background-color:#E2E8F0;">&nbsp;</div>

              <p style="margin:0;padding:0 10px;font-size:13px;line-height:1.55;color:#475569;">
                ${escapeHtml(securityNotice)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0 0 0;background-color:#FFFFFF;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" valign="bottom" style="padding:0 12px 18px 28px;">
                    <div style="font-size:13.5px;line-height:1.45;color:#475569;">Trân trọng,</div>
                    <div style="font-size:14.5px;line-height:1.4;font-weight:800;color:${meta.brandHighlight};margin-top:2px;">
                      ${escapeHtml(meta.signatureTeam)}
                    </div>
                  </td>
                  <td align="right" valign="bottom" style="padding:0;line-height:0;">
                    <img src="${waveUrl}" width="210" alt="" style="display:block;width:210px;max-width:100%;height:auto;border:0;outline:none;" />
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    fromName: meta.fromName,
    subject,
    text,
    html,
    attachments: [],
  };
}

module.exports = {
  escapeHtml,
  resolveEmailPublicOrigin,
  buildEmailAssetUrl,
  resolveEmailBrand,
  getBrandMeta,
  buildOtpEmailPayload,
};
