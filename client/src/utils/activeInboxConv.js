let activeInboxConvId = '';

export function setActiveInboxConvId(convId) {
  activeInboxConvId = String(convId || '').trim();
}

export function getActiveInboxConvId() {
  return activeInboxConvId;
}
