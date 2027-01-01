import React from 'react';
import { useNavigate } from 'react-router-dom';
import { getChatStickerFromMessage } from './chatStickers';
import ChatStickerImage from '../components/ChatStickerImage';
import { useLanguage } from '../context/LanguageContext';
import {
  CHAT_DEEP_LINK_RE,
  GO_LINK_RE,
  emphasizeStepLine,
  excelColLabel,
  isSeparatorRow,
  isTableRow,
  parseTableCells,
} from './messageRichTextUtils';
import { normalizeAiSymbols } from '../../../shared/ai/normalizeAiSymbols.mjs';

/** Deep-link token embedded in chat text: ⟦chat:student:ID|Display Name⟧ */
const EMBED_RE = /⟦chat:(student|teacher|admin|staff):([^|⟧]+)\|([^⟧]+)⟧|⟦go:(\/[^|⟧]+)\|([^⟧]+)⟧|⟦student_detail:([^|⟧:]+)(?::([^|⟧:]+))?(?::([^|⟧]+))?\|([^⟧]+)⟧/g;
const URL_RE = /(https?:\/\/[^\s<]+[^.,;:!?\s<])/gi;
const MARK_RE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
const GO_PATH_RE = /^\/(student|teacher)(\/|#|\?|$)/i;

function openChatFromToken(person) {
  window.dispatchEvent(new CustomEvent('cms:open-chat', { detail: person }));
}

function openStudentDetailFromToken(id, tab, scheduleId) {
  window.dispatchEvent(new CustomEvent('open-student-detail', { detail: { id, tab, scheduleId } }));
}

function linkClass(mine) {
  return mine
    ? 'cms-fm-link is-mine underline font-bold'
    : 'cms-fm-link underline font-bold text-blue-700 hover:text-blue-900';
}

function fnClass(name) {
  const u = String(name || '').toUpperCase().replace(/[^A-Z0-9.]/g, '');
  if (u.startsWith('SUM')) return 'bg-emerald-100 text-emerald-800';
  if (u.includes('LOOKUP')) return 'bg-violet-100 text-violet-800';
  if (u === 'IF' || u.startsWith('IF')) return 'bg-amber-100 text-amber-900';
  return 'bg-sky-100 text-sky-800';
}

function highlightChunk(chunk, highlight, keyPrefix) {
  const needle = String(highlight || '').trim();
  if (!needle) return [chunk];
  const parts = String(chunk).split(new RegExp(`(${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'));
  return parts.map((part, index) => part && part.toLocaleLowerCase() === needle.toLocaleLowerCase()
    ? <mark key={`${keyPrefix}-hit-${index}`} className="rounded bg-emerald-100 px-0.5 text-inherit">{part}</mark>
    : part);
}

function renderMarks(chunk, keyPrefix, highlight = '', inTable = false) {
  if (!chunk) return [];
  const out = [];
  let last = 0;
  const re = new RegExp(MARK_RE.source, 'g');
  let m;
  while ((m = re.exec(chunk)) !== null) {
    if (m.index > last) out.push(...highlightChunk(chunk.slice(last, m.index), highlight, `${keyPrefix}-plain`));
    const token = m[0];
    const k = `${keyPrefix}-${m.index}`;
    if (token.startsWith('`') && token.endsWith('`')) {
      const inner = token.slice(1, -1);
      out.push(
        <span
          key={k}
          className={`inline-block font-mono font-bold ${inTable ? 'text-[11.5px] px-1 py-0.5' : 'text-[12px] px-1.5 py-0.5'} rounded-md mx-0.5 align-baseline ${fnClass(inner)}`}
        >
          {highlightChunk(inner, highlight, k)}
        </span>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      out.push(<strong key={k} className="font-bold">{highlightChunk(token.slice(2, -2), highlight, k)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      out.push(<em key={k} className="italic text-slate-600">{highlightChunk(token.slice(1, -1), highlight, k)}</em>);
    } else {
      out.push(...highlightChunk(token, highlight, k));
    }
    last = m.index + token.length;
  }
  if (last < chunk.length) out.push(...highlightChunk(chunk.slice(last), highlight, `${keyPrefix}-tail`));
  return out;
}

function renderTextWithUrls(chunk, segIdx, mine, highlight = '') {
  const nodes = [];
  let tLast = 0;
  const urlRe = new RegExp(URL_RE.source, 'gi');
  let tMatch;
  while ((tMatch = urlRe.exec(chunk)) !== null) {
    if (tMatch.index > tLast) {
      nodes.push(...renderMarks(chunk.slice(tLast, tMatch.index), `m-${segIdx}-${tLast}`, highlight));
    }
    const url = tMatch[0];
    nodes.push(
      <a
        key={`url-${segIdx}-${tMatch.index}`}
        href={url}
        target="_blank"
        rel="noreferrer"
        className={mine ? 'cms-fm-link is-mine' : 'cms-fm-link'}
        onClick={(e) => e.stopPropagation()}
      >
        {highlightChunk(url, highlight, `url-${segIdx}-${tMatch.index}`)}
      </a>,
    );
    tLast = tMatch.index + url.length;
  }
  if (tLast < chunk.length) {
    nodes.push(...renderMarks(chunk.slice(tLast), `m-${segIdx}-${tLast}`, highlight));
  }
  return nodes;
}

function renderMdTable(rawRows, key, mine) {
  const rows = [];
  rawRows.forEach((line) => {
    if (isSeparatorRow(line)) return;
    rows.push(parseTableCells(line));
  });
  if (rows.length < 2) return null;
  const colCount = Math.max(...rows.map((r) => r.length), 1);
  const pad = (row) => {
    const next = [...row];
    while (next.length < colCount) next.push('');
    return next.slice(0, colCount);
  };
  const line = mine ? 'border-white/40' : 'border-slate-200';
  const gutterBg = mine ? 'bg-white/20' : 'bg-[#eef2f6]';
  const gutterFg = mine ? 'text-white/90' : 'text-slate-500';
  const dataHeadBg = mine ? 'bg-white/15' : 'bg-[#f1f5f9]';
  const cell = `border ${line} px-2.5 py-2 whitespace-normal break-words text-left align-top text-[12.5px] leading-[18px]`;
  const gutter = `border ${line} ${gutterBg} ${gutterFg} px-1 py-1.5 text-center font-bold text-[10.5px] leading-none whitespace-nowrap select-none`;
  return (
    <div key={key} className="cms-xl-table-wrap my-2 w-full max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      <table className="w-full min-w-[340px] border-collapse text-[12.5px] leading-relaxed font-normal">
        <thead>
          <tr>
            <th className={`${gutter} w-7`} aria-hidden="true" />
            {Array.from({ length: colCount }, (_, i) => (
              <th key={`${key}-col-${i}`} className={gutter}>
                {excelColLabel(i)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={`${key}-r-${ri}`} className={ri > 0 && ri % 2 === 0 ? 'bg-slate-50/60' : undefined}>
              <th className={gutter}>{ri + 1}</th>
              {pad(row).map((c, ci) => {
                const isTitleRow = ri === 0;
                const isCriteriaCol = !isTitleRow && ci === 0;
                const Tag = isTitleRow ? 'th' : 'td';
                return (
                  <Tag
                    key={`${key}-r-${ri}-${ci}`}
                    className={`${cell} ${isTitleRow ? `${dataHeadBg} font-bold text-slate-900` : isCriteriaCol ? 'bg-slate-50/80 font-semibold text-slate-900' : 'font-normal text-slate-700'}`}
                  >
                    {renderMarks(c, `${key}-r-${ri}-${ci}`, '', true)}
                  </Tag>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function isFormulaLine(line) {
  const trimmed = String(line || '').trim();
  return trimmed.startsWith('=') && /^=[A-Z0-9_.]+\(/i.test(trimmed);
}

function renderTextBlocks(chunk, segIdx, mine, highlight = '', tr = (s) => s) {
  const lines = String(chunk || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  let prevWasBlock = true;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trLine = tr(rawLine);
    const trimmed = trLine.trim();

    if (trimmed.startsWith('```')) {
      const start = i;
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      out.push(
        <pre
          key={`code-${segIdx}-${start}`}
          className={mine
            ? 'my-1.5 overflow-x-auto rounded-lg border border-white/30 bg-white/15 px-3 py-2 font-mono text-[12.5px] leading-relaxed text-white whitespace-pre-wrap'
            : 'my-1.5 overflow-x-auto rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 font-mono text-[12.5px] leading-relaxed text-emerald-900 whitespace-pre-wrap'}
        >
          {codeLines.join('\n')}
        </pre>,
      );
      prevWasBlock = true;
      continue;
    }

    if (isTableRow(rawLine)) {
      const start = i;
      const rows = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(lines[i]);
        i += 1;
      }
      const dataRows = rows.filter((r) => !isSeparatorRow(r));
      if (dataRows.length >= 2) {
        const table = renderMdTable(rows, `tbl-${segIdx}-${start}`, mine);
        if (table) out.push(table);
        prevWasBlock = true;
        continue;
      }
      rows.forEach((line, li) => {
        const tblTrLine = tr(line);
        if (!prevWasBlock) out.push('\n');
        out.push(...renderTextWithUrls(emphasizeStepLine(tblTrLine), `${segIdx}-${start}-${li}`, mine, highlight));
        prevWasBlock = false;
      });
      continue;
    }

    if (isFormulaLine(trLine)) {
      out.push(
        <div
          key={`formula-${segIdx}-${i}`}
          className={mine
            ? 'my-1.5 rounded-lg border border-white/30 bg-white/15 px-2.5 py-1.5 font-mono text-[12.5px] font-bold text-white'
            : 'my-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[12.5px] font-bold text-emerald-800'}
        >
          {trimmed}
        </div>,
      );
      prevWasBlock = true;
      i += 1;
      continue;
    }

    const headingMatch = /^#{1,4}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      out.push(
        <div
          key={`hd-${segIdx}-${i}`}
          className={`mt-2 mb-0.5 text-[14.5px] font-bold leading-snug ${mine ? 'text-white' : 'text-slate-900'}`}
        >
          {renderTextWithUrls(headingMatch[1], `${segIdx}-hd-${i}`, mine, highlight)}
        </div>,
      );
      prevWasBlock = true;
      i += 1;
      continue;
    }

    const bulletMatch = /^(\s*)[-*•]\s+(.+)$/.exec(trLine);
    if (bulletMatch) {
      const isNested = bulletMatch[1].length >= 2;
      out.push(
        <div key={`bl-${segIdx}-${i}`} className={`my-0.5 flex items-start gap-2 leading-relaxed ${isNested ? 'pl-4' : 'pl-0.5'}`}>
          <span className={`shrink-0 font-bold ${mine ? 'text-white/90' : 'text-blue-600'}`} aria-hidden="true">
            {isNested ? '◦' : '•'}
          </span>
          <div className="min-w-0 flex-1">
            {renderTextWithUrls(bulletMatch[2], `${segIdx}-bl-${i}`, mine, highlight)}
          </div>
        </div>,
      );
      prevWasBlock = true;
      i += 1;
      continue;
    }

    if (!trimmed) {
      out.push('\n');
      prevWasBlock = true;
      i += 1;
      continue;
    }

    if (!prevWasBlock) out.push('\n');
    out.push(...renderTextWithUrls(emphasizeStepLine(trLine), `${segIdx}-${i}`, mine, highlight));
    prevWasBlock = false;
    i += 1;
  }
  return out;
}

/**
 * Render message text: http(s) links, LMS go-links, chat tokens, **bold** *italic* `FUNC`, markdown tables.
 */
export function MessageRichText({ text, mine = false, highlight = '', payload = null }) {
  const navigate = useNavigate();
  const { tr } = useLanguage();
  const baseRaw = String(text || '');
  const raw = normalizeAiSymbols(tr(baseRaw));
  if (!raw) return null;
  const sticker = getChatStickerFromMessage({ content: raw, payload });
  if (sticker) {
    return (
      <span className="cms-chat-sticker-message">
        <ChatStickerImage sticker={sticker} allowFallback className="cms-chat-sticker-image" />
      </span>
    );
  }

  const segments = [];
  const embedRe = new RegExp(EMBED_RE.source, 'g');
  let last = 0;
  let match;
  while ((match = embedRe.exec(raw)) !== null) {
    if (match.index > last) {
      segments.push({ type: 'text', value: raw.slice(last, match.index) });
    }
    if (match[1]) {
      segments.push({
        type: 'chat',
        role: match[1],
        id: match[2],
        name: match[3],
        key: `chat-${match.index}`,
      });
    } else if (match[4]) {
      segments.push({
        type: 'go',
        path: match[4],
        label: match[5],
        key: `go-${match.index}`,
      });
    } else if (match[6]) {
      segments.push({
        type: 'student_detail',
        id: match[6],
        tab: match[7],
        scheduleId: match[8],
        name: match[9],
        key: `student_detail-${match.index}`,
      });
    }
    last = match.index + match[0].length;
  }
  if (last < raw.length) segments.push({ type: 'text', value: raw.slice(last) });

  const nodes = [];
  segments.forEach((seg, segIdx) => {
    if (seg.type === 'chat') {
      nodes.push(
        <button
          key={seg.key}
          type="button"
          className={`${linkClass(mine)} bg-transparent border-0 p-0 cursor-pointer inline`}
          title={`Nhắn tin với ${seg.name}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openChatFromToken({
              id: String(seg.id),
              name: seg.name,
              role: seg.role,
            });
          }}
        >
          {seg.name}
        </button>,
      );
      return;
    }
    if (seg.type === 'student_detail') {
      nodes.push(
        <button
          key={seg.key}
          type="button"
          className={`${linkClass(mine)} bg-transparent border-0 p-0 cursor-pointer inline`}
          title={`Xem hồ sơ: ${seg.name}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openStudentDetailFromToken(seg.id, seg.tab, seg.scheduleId);
          }}
        >
          {seg.name}
        </button>,
      );
      return;
    }
    if (seg.type === 'go') {
      const goLabel = tr(seg.label);
      const ok = GO_PATH_RE.test(String(seg.path || ''));
      if (!ok) {
        nodes.push(goLabel || seg.path);
        return;
      }
      nodes.push(
        <button
          key={seg.key}
          type="button"
          className={`${linkClass(mine)} bg-transparent border-0 p-0 cursor-pointer inline`}
          title={seg.path}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const rawPath = String(seg.path || '');
            const hashIdx = rawPath.indexOf('#');
            if (hashIdx === -1) {
              navigate(rawPath);
              return;
            }
            navigate({
              pathname: rawPath.slice(0, hashIdx) || '/',
              hash: rawPath.slice(hashIdx + 1),
            });
          }}
        >
          {goLabel}
        </button>,
      );
      return;
    }
    nodes.push(...renderTextBlocks(seg.value, segIdx, mine, highlight, tr));
  });

  return <>{nodes.length ? nodes : raw}</>;
}
