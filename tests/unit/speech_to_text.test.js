const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { MAX_AUDIO_BASE64, parseAudioInput, cleanTranscript } = require('../../services/ai/speechToText');

const rejects = (input, status) => assert.throws(
  () => parseAudioInput(input),
  (err) => err.status === status && err.expose === true,
);

describe('Ghi âm thành chữ: kiểm tra đầu vào', () => {
  it('nhận các định dạng mà trình duyệt và app ghi ra', () => {
    assert.equal(parseAudioInput({ audioBase64: 'QUJD', mimeType: 'audio/webm;codecs=opus' }).mimeType, 'audio/webm');
    assert.equal(parseAudioInput({ audioBase64: 'QUJD', mimeType: 'audio/m4a' }).mimeType, 'audio/mp4');
    assert.equal(parseAudioInput({ audioBase64: 'data:audio/mp4;base64,QUJD', mimeType: 'audio/mp4' }).data, 'QUJD');
  });

  it('từ chối đoạn ghi rỗng, quá dài, hỏng hoặc không phải âm thanh', () => {
    rejects({ audioBase64: '', mimeType: 'audio/webm' }, 400);
    rejects({ audioBase64: 'A'.repeat(MAX_AUDIO_BASE64 + 1), mimeType: 'audio/webm' }, 413);
    rejects({ audioBase64: 'không phải base64', mimeType: 'audio/webm' }, 400);
    rejects({ audioBase64: 'QUJD', mimeType: 'image/png' }, 415);
  });

  it('chỉ trả chữ khi model báo có người nói', () => {
    assert.equal(cleanTranscript('{"hasSpeech":true,"text":" Xin chào "}'), 'Xin chào');
    assert.equal(cleanTranscript('{"hasSpeech":false,"text":"câu tự bịa"}'), '');
    assert.equal(cleanTranscript('không phải JSON'), '');
  });
});
