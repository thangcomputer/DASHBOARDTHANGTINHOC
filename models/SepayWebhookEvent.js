const mongoose = require('mongoose');

const sepayWebhookEventSchema = new mongoose.Schema({
  gatewayTxnId: { type: String, required: true, unique: true },
  amount: { type: Number, default: 0 },
  content: { type: String, default: '' },
  matched: { type: Boolean, default: false },
  matchedRef: { type: String, default: '' },
  rawSummary: { type: String, default: '' },
  /** Phiên thanh toán đã nhận giao dịch này - để lần gửi lại khớp đúng phiên dù phiên đã quá 15 phút. */
  sessionId: { type: String, default: '' },
  /** Đang được một request xử lý tới thời điểm này - chặn hai lần gửi chạy song song. */
  leaseUntil: { type: Date, default: null },
}, { timestamps: true });

sepayWebhookEventSchema.index({ createdAt: -1 });

module.exports = mongoose.model('SepayWebhookEvent', sepayWebhookEventSchema);
