'use strict';

const fs = require('fs');
const path = require('path');

const EMAIL_ASSETS_DIR = path.join(__dirname, '..', '..', 'assets', 'email');

const BRAND_CONFIG = Object.freeze({
  dewskill: {
    brand: 'dewskill',
    name: 'DewSkill',
    fromName: 'DewSkill',
    subjectPrefix: '[DewSkill]',
    logoPath: path.join(EMAIL_ASSETS_DIR, 'dewskill-logo.png'),
    logoAlt: 'DewSkill',
    logoHeight: 42,
    accentTop: 'linear-gradient(90deg, #16A34A 0%, #10B981 55%, #34D399 100%)',
    accentBgFallback: '#10B981',
    accentColor: '#15803D',
    badgeBg: '#ECFDF5',
    badgeBorder: '#A7F3D0',
    badgeText: '#047857',
    otpBg: '#F0FDF4',
    otpBorder: '#86EFAC',
    otpText: '#065F46',
    footerTitle: 'DewSkill · Nền tảng học Tin học thông minh',
  },
  center: {
    brand: 'center',
    name: 'Thắng Tin Học',
    fromName: 'Thắng Tin Học',
    subjectPrefix: '[Thắng Tin Học]',
    logoPath: path.join(EMAIL_ASSETS_DIR, 'thang-tin-hoc-logo.png'),
    logoAlt: 'Thắng Tin Học',
    logoHeight: 42,
    accentTop: 'linear-gradient(90deg, #991B1B 0%, #DC2626 60%, #EF4444 100%)',
    accentBgFallback: '#DC2626',
    accentColor: '#B91C1C',
    badgeBg: '#FEF2F2',
    badgeBorder: '#FECACA',
    badgeText: '#991B1B',
    otpBg: '#FEF2F2',
    otpBorder: '#FCA5A5',
    otpText: '#7F1D1D',
    footerTitle: 'Trung tâm Thắng Tin Học · Phát triển tri thức Việt',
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

function buildBrandLogoAttachment(brand) {
  const meta = getBrandMeta(brand);
  if (!fs.existsSync(meta.logoPath)) return [];
  return [
    {
      filename: path.basename(meta.logoPath),
      path: meta.logoPath,
      cid: 'brand-logo',
      contentDisposition: 'inline',
    },
  ];
}

function formatOtpDigits(otp) {
  const clean = String(otp || '').trim();
  return clean.split('').join(' ');
}

function buildOtpEmailPayload({
  brand = 'center',
  recipientName = 'bạn',
  badgeLabel = 'Xác thực tài khoản',
  heading = 'Mã xác nhận của bạn',
  introHtml = '',
  codeLabel = 'MÃ XÁC NHẬN 6 SỐ',
  otp = '',
  expiryMinutes = 5,
  securityBullets = [],
  subject = '',
  text = '',
} = {}) {
  const meta = getBrandMeta(brand);
  const attachments = buildBrandLogoAttachment(meta.brand);
  const hasLogo = attachments.length > 0;
  const safeName = escapeHtml(recipientName || 'bạn');
  const safeBadge = escapeHtml(badgeLabel);
  const safeHeading = escapeHtml(heading);
  const safeCodeLabel = escapeHtml(codeLabel);
  const safeOtp = escapeHtml(formatOtpDigits(otp));
  const safeMinutes = Math.max(1, Number(expiryMinutes) || 5);

  const logoBlockHtml = hasLogo
    ? `<img src="cid:brand-logo" alt="${escapeHtml(meta.logoAlt)}" height="${meta.logoHeight}" style="display:block;margin:0 auto;height:${meta.logoHeight}px;width:auto;max-width:240px;border:0;outline:none;text-decoration:none;" />`
    : `<div style="font-size:22px;font-weight:900;color:${meta.accentColor};letter-spacing:0.2px;">${escapeHtml(meta.name)}</div>`;

  const bulletsHtml = (Array.isArray(securityBullets) && securityBullets.length
    ? securityBullets
    : [
      'Tuyệt đối không chia sẻ mã xác nhận này cho bất kỳ ai.',
      'Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email một cách an toàn.',
    ]
  )
    .map((line) => `<li style="margin:0 0 6px 0;padding:0;">${escapeHtml(line)}</li>`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(subject || safeHeading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F1F5F9;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 10px 28px rgba(15,23,42,0.06);">
          <tr>
            <td style="height:5px;line-height:5px;font-size:1px;background:${meta.accentBgFallback};background-image:${meta.accentTop};">&nbsp;</td>
          </tr>
          <tr>
            <td align="center" style="padding:28px 28px 18px 28px;border-bottom:1px solid #F1F5F9;">
              ${logoBlockHtml}
              <div style="margin-top:16px;">
                <span style="display:inline-block;padding:5px 14px;border-radius:999px;background-color:${meta.badgeBg};border:1px solid ${meta.badgeBorder};color:${meta.badgeText};font-size:11px;font-weight:800;letter-spacing:0.7px;text-transform:uppercase;">
                  ${safeBadge}
                </span>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px 22px 28px;color:#0F172A;">
              <h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.35;font-weight:800;color:#0F172A;">
                ${safeHeading}
              </h1>
              <p style="margin:0 0 10px 0;font-size:15px;line-height:1.6;color:#334155;">
                Xin chào <strong>${safeName}</strong>,
              </p>
              <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#475569;">
                ${introHtml}
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;">
                <tr>
                  <td align="center" style="background-color:${meta.otpBg};border:1.5px solid ${meta.otpBorder};border-radius:16px;padding:22px 16px;">
                    <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;color:${meta.accentColor};text-transform:uppercase;margin-bottom:10px;">
                      ${safeCodeLabel}
                    </div>
                    <div style="font-family:'Consolas','Courier New',monospace;font-size:36px;line-height:1.2;font-weight:900;letter-spacing:6px;color:${meta.otpText};user-select:all;-webkit-user-select:all;">
                      ${safeOtp}
                    </div>
                    <div style="margin-top:12px;">
                      <span style="display:inline-block;padding:4px 12px;border-radius:999px;background-color:#FFFFFF;border:1px solid ${meta.badgeBorder};font-size:12px;font-weight:700;color:${meta.accentColor};">
                        Có hiệu lực trong ${safeMinutes} phút
                      </span>
                    </div>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="background-color:#F8FAFC;border-left:3px solid ${meta.accentColor};border-radius:0 12px 12px 0;padding:14px 16px;">
                    <ul style="margin:0;padding:0 0 0 16px;font-size:12.5px;line-height:1.6;color:#64748B;">
                      ${bulletsHtml}
                    </ul>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 24px;">
              <p style="margin:0 0 4px 0;font-size:12px;font-weight:700;color:#475569;">
                ${escapeHtml(meta.footerTitle)}
              </p>
              <p style="margin:0;font-size:11px;color:#94A3B8;">
                Email được gửi tự động · Vui lòng không trả lời trực tiếp thư này.
              </p>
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
    attachments,
  };
}

module.exports = {
  escapeHtml,
  resolveEmailBrand,
  getBrandMeta,
  buildBrandLogoAttachment,
  buildOtpEmailPayload,
};
