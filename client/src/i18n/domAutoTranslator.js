import { translateText } from '../../../shared/i18n/translate.mjs';

const HARD_SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'CODE',
  'PRE',
]);

const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const BUTTON_INPUT_TYPES = new Set(['button', 'submit', 'reset']);

const originalTextMap = new WeakMap();
const lastWrittenTextMap = new WeakMap();
const originalAttrMap = new WeakMap();
const lastWrittenAttrMap = new WeakMap();
const groupedElements = new WeakSet();

let originalDocTitle = null;
let lastWrittenDocTitle = null;

function isHardSkippedElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (HARD_SKIP_TAGS.has(el.tagName)) return true;
  if (typeof el.closest === 'function') {
    const blocked = el.closest(
      'script, style, noscript, template, code, pre, [contenteditable="true"], [contenteditable=""], [data-no-translate="true"], [data-no-translate=""], .notranslate'
    );
    if (blocked) return true;
  }
  return false;
}

function isSkippedTextElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (isHardSkippedElement(el)) return true;
  if (el.tagName === 'TEXTAREA') return true;
  return typeof el.closest === 'function' ? Boolean(el.closest('textarea')) : false;
}

function getElementForTextNode(node) {
  return node?.parentElement || node?.parentNode || null;
}

function getContiguousTextRuns(el) {
  const runs = [];
  if (!el || !el.childNodes) return runs;
  let current = [];
  for (let i = 0; i < el.childNodes.length; i += 1) {
    const child = el.childNodes[i];
    if (child.nodeType === 3) {
      current.push(child);
    } else {
      if (current.length >= 2) runs.push(current);
      current = [];
    }
  }
  if (current.length >= 2) runs.push(current);
  return runs;
}

export const getDirectTextNodes = getContiguousTextRuns;

function syncTextRun(textNodes, lang, handledNodes) {
  const sources = textNodes.map((node) => {
    const current = node.nodeValue ?? '';
    const lastWritten = lastWrittenTextMap.get(node);
    if (!originalTextMap.has(node) || (lastWritten !== undefined && current !== lastWritten)) {
      originalTextMap.set(node, current);
    }
    return originalTextMap.get(node) ?? current;
  });

  const combinedSource = sources.join('');
  if (!combinedSource.trim()) return false;

  if (lang !== 'en') {
    textNodes.forEach((node, idx) => {
      const orig = sources[idx];
      lastWrittenTextMap.set(node, orig);
      if (node.nodeValue !== orig) node.nodeValue = orig;
      handledNodes?.add(node);
    });
    return true;
  }

  const combinedTarget = translateText(combinedSource, 'en');
  if (combinedTarget !== combinedSource) {
    textNodes.forEach((node, idx) => {
      const nextVal = idx === 0 ? combinedTarget : '';
      lastWrittenTextMap.set(node, nextVal);
      if (node.nodeValue !== nextVal) node.nodeValue = nextVal;
      handledNodes?.add(node);
    });
    return true;
  }

  textNodes.forEach((node) => {
    syncTextNode(node, lang);
    handledNodes?.add(node);
  });
  return true;
}

function syncTextGroupElement(el, lang, handledNodes) {
  if (!el || el.nodeType !== 1 || isSkippedTextElement(el)) return false;
  const runs = getContiguousTextRuns(el);
  if (runs.length === 0) return false;

  let anySynced = false;
  for (const run of runs) {
    if (syncTextRun(run, lang, handledNodes)) {
      anySynced = true;
    }
  }
  if (anySynced && lang === 'en') {
    groupedElements.add(el);
  } else if (lang !== 'en') {
    groupedElements.delete(el);
  }
  return anySynced;
}

function restoreElementIfCollapsed(el, lang) {
  if (!el || !groupedElements.has(el)) return;
  const runs = getContiguousTextRuns(el);
  if (runs.length === 0) {
    groupedElements.delete(el);
    for (let i = 0; i < el.childNodes.length; i += 1) {
      const node = el.childNodes[i];
      if (node.nodeType !== 3) continue;
      const orig = originalTextMap.get(node);
      if (orig !== undefined && lastWrittenTextMap.get(node) === node.nodeValue) {
        node.nodeValue = orig;
        lastWrittenTextMap.set(node, orig);
      }
      syncTextNode(node, lang);
    }
  }
}

function syncTextNode(node, lang) {
  if (!node || node.nodeType !== 3) return;
  const parent = getElementForTextNode(node);
  if (!parent || isSkippedTextElement(parent)) return;

  const current = node.nodeValue ?? '';
  if (!current.trim()) return;

  const lastWritten = lastWrittenTextMap.get(node);
  // If external code/React updated the text node cleanly (or first time seen), capture as new source.
  if (!originalTextMap.has(node) || (lastWritten !== undefined && current !== lastWritten)) {
    originalTextMap.set(node, current);
  }

  const source = originalTextMap.get(node) ?? current;
  const target = lang === 'en' ? translateText(source, 'en') : source;

  lastWrittenTextMap.set(node, target);
  if (current !== target) {
    node.nodeValue = target;
  }
}

function syncElementAttributes(el, lang) {
  if (!el || el.nodeType !== 1 || isHardSkippedElement(el)) return;

  let origAttrs = originalAttrMap.get(el);
  let lastAttrs = lastWrittenAttrMap.get(el);

  let attrs = TRANSLATABLE_ATTRS;
  if (el.tagName === 'INPUT' && BUTTON_INPUT_TYPES.has((el.type || '').toLowerCase())) {
    attrs = [...TRANSLATABLE_ATTRS, 'value'];
  } else if (el.tagName === 'OPTGROUP' || el.tagName === 'OPTION') {
    attrs = [...TRANSLATABLE_ATTRS, 'label'];
  }

  for (const attr of attrs) {
    if (!el.hasAttribute(attr)) continue;
    const current = el.getAttribute(attr);
    if (current == null || !String(current).trim()) continue;

    if (!origAttrs) {
      origAttrs = {};
      originalAttrMap.set(el, origAttrs);
    }
    if (!lastAttrs) {
      lastAttrs = {};
      lastWrittenAttrMap.set(el, lastAttrs);
    }

    if (!(attr in origAttrs) || (lastAttrs[attr] !== undefined && current !== lastAttrs[attr])) {
      origAttrs[attr] = current;
    }

    const source = origAttrs[attr] ?? current;
    const target = lang === 'en' ? translateText(source, 'en') : source;

    lastAttrs[attr] = target;
    if (current !== target) {
      el.setAttribute(attr, target);
    }
  }
}

export function syncDocumentTitle(lang) {
  if (typeof document === 'undefined') return;
  if (document.documentElement?.dataset?.tabTitleBlinking === '1') return;
  const current = document.title ?? '';
  if (!current) return;

  if (originalDocTitle === null || (lastWrittenDocTitle !== null && current !== lastWrittenDocTitle)) {
    originalDocTitle = current;
  }
  const source = originalDocTitle ?? current;
  const target = lang === 'en' ? translateText(source, 'en') : source;

  lastWrittenDocTitle = target;
  if (current !== target) {
    document.title = target;
  }
}

export function translateSubtree(root, lang) {
  if (!root || typeof document === 'undefined') return;

  if (root.nodeType === 3) {
    const parent = getElementForTextNode(root);
    const handledNodes = new Set();
    if (parent && syncTextGroupElement(parent, lang, handledNodes) && handledNodes.has(root)) {
      return;
    }
    syncTextNode(root, lang);
    return;
  }

  const handledNodes = new Set();

  if (root.nodeType === 1) {
    if (isHardSkippedElement(root)) return;
    syncElementAttributes(root, lang);
    syncTextGroupElement(root, lang, handledNodes);
  }

  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        if (node.nodeType === 1 && isHardSkippedElement(node)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    }
  );

  let currentNode = walker.nextNode();
  while (currentNode) {
    if (currentNode.nodeType === 1) {
      syncElementAttributes(currentNode, lang);
      syncTextGroupElement(currentNode, lang, handledNodes);
    } else if (currentNode.nodeType === 3) {
      if (!handledNodes.has(currentNode)) {
        syncTextNode(currentNode, lang);
      }
    }
    currentNode = walker.nextNode();
  }
}

export function startDomAutoTranslation(getLanguage) {
  if (typeof document === 'undefined' || !document.body) {
    return { applyNow() {}, destroy() {} };
  }

  const pendingTargets = new Set();
  let flushScheduled = false;
  let observing = false;
  let hasAppliedEnglish = false;
  let destroyed = false;

  const hasAncestorInSet = (node, set) => {
    let p = node?.parentElement || node?.parentNode || null;
    while (p) {
      if (set.has(p)) return true;
      p = p.parentElement || p.parentNode || null;
    }
    return false;
  };

  const flushPendingTargets = () => {
    flushScheduled = false;
    if (destroyed) {
      pendingTargets.clear();
      return;
    }
    const lang = getLanguage();
    if (lang !== 'en' || pendingTargets.size === 0) {
      pendingTargets.clear();
      return;
    }
    const batch = Array.from(pendingTargets);
    const batchSet = new Set(batch);
    pendingTargets.clear();
    for (const node of batch) {
      if (!node || hasAncestorInSet(node, batchSet)) continue;
      translateSubtree(node, lang);
    }
  };

  const scheduleTarget = (node) => {
    if (!node) return;
    pendingTargets.add(node);
    if (!flushScheduled) {
      flushScheduled = true;
      if (typeof queueMicrotask === 'function') {
        queueMicrotask(flushPendingTargets);
      } else {
        Promise.resolve().then(flushPendingTargets);
      }
    }
  };

  const observer = new MutationObserver((mutations) => {
    const lang = getLanguage();
    if (lang !== 'en') {
      return;
    }

    for (const m of mutations) {
      if (m.type === 'characterData') {
        const node = m.target;
        if (node.nodeValue !== lastWrittenTextMap.get(node)) {
          const parent = getElementForTextNode(node);
          const handled = new Set();
          if (parent && syncTextGroupElement(parent, lang, handled) && handled.has(node)) {
            continue;
          }
          syncTextNode(node, lang);
        }
      } else if (m.type === 'attributes') {
        const el = m.target;
        const attrName = m.attributeName;
        if (
          el &&
          attrName &&
          el.getAttribute?.(attrName) !== lastWrittenAttrMap.get(el)?.[attrName]
        ) {
          syncElementAttributes(el, lang);
        }
      } else if (m.type === 'childList') {
        const parent = m.target;
        if (parent && parent.nodeType === 1 && !isSkippedTextElement(parent)) {
          if (m.removedNodes && m.removedNodes.length > 0) {
            restoreElementIfCollapsed(parent, lang);
          }
          if (getContiguousTextRuns(parent).length > 0) {
            scheduleTarget(parent);
            continue;
          }
        }
        m.addedNodes.forEach((added) => {
          if (added && added.nodeType === 1) {
            scheduleTarget(added);
          } else if (added && added.nodeType === 3) {
            const p = getElementForTextNode(added);
            scheduleTarget(p && getContiguousTextRuns(p).length > 0 ? p : added);
          }
        });
      }
    }
  });

  // Also observe <title> changes in <head>
  let titleObserver = null;
  const titleEl = document.querySelector('title');
  if (titleEl) {
    titleObserver = new MutationObserver(() => {
      if (document.documentElement?.dataset?.tabTitleBlinking === '1') return;
      const lang = getLanguage();
      if (lang !== 'en') return;
      if (document.title !== lastWrittenDocTitle) {
        syncDocumentTitle(lang);
      }
    });
  }

  const connectObservers = () => {
    if (observing || destroyed) return;
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRS, 'label'],
    });
    if (titleObserver && titleEl) {
      titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });
    }
    observing = true;
  };

  const disconnectObservers = () => {
    if (!observing) return;
    observer.disconnect();
    if (titleObserver) titleObserver.disconnect();
    pendingTargets.clear();
    observing = false;
  };

  const applyAll = () => {
    if (destroyed) return;
    const lang = getLanguage();
    if (lang !== 'en') {
      disconnectObservers();
      if (!hasAppliedEnglish) return;
      syncDocumentTitle('vi');
      translateSubtree(document.body, 'vi');
      hasAppliedEnglish = false;
      return;
    }
    hasAppliedEnglish = true;
    syncDocumentTitle('en');
    translateSubtree(document.body, 'en');
    connectObservers();
  };

  // Wrap native browser alert/confirm/prompt dialogs when translating to English
  const origAlert = typeof window !== 'undefined' ? window.alert : null;
  const origConfirm = typeof window !== 'undefined' ? window.confirm : null;
  const origPrompt = typeof window !== 'undefined' ? window.prompt : null;
  if (typeof window !== 'undefined') {
    if (typeof origAlert === 'function') {
      window.alert = (msg) => {
        const lang = getLanguage();
        const nextMsg = lang === 'en' && typeof msg === 'string' ? translateText(msg, 'en') : msg;
        return origAlert.call(window, nextMsg);
      };
    }
    if (typeof origConfirm === 'function') {
      window.confirm = (msg) => {
        const lang = getLanguage();
        const nextMsg = lang === 'en' && typeof msg === 'string' ? translateText(msg, 'en') : msg;
        return origConfirm.call(window, nextMsg);
      };
    }
    if (typeof origPrompt === 'function') {
      window.prompt = (msg, defaultVal) => {
        const lang = getLanguage();
        const nextMsg = lang === 'en' && typeof msg === 'string' ? translateText(msg, 'en') : msg;
        return origPrompt.call(window, nextMsg, defaultVal);
      };
    }
  }

  applyAll();

  return {
    applyNow() {
      applyAll();
    },
    destroy() {
      destroyed = true;
      disconnectObservers();
      if (typeof window !== 'undefined') {
        if (origAlert) window.alert = origAlert;
        if (origConfirm) window.confirm = origConfirm;
        if (origPrompt) window.prompt = origPrompt;
      }
    },
  };
}
