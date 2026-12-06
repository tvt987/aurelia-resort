import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchitectureDoc from '../../docs/03-tech-architecture.md?raw';
import engineeringSkillsDoc from '../../docs/04-engineering-skills.md?raw';
import type { Locale } from '../engines/catalog';
import { CheckIcon, CloseIcon, CopyIcon, FileTextIcon } from './Icons';

export interface ProjectDocEntry {
  readonly id: 'overview' | 'user-guide' | 'tech-architecture' | 'engineering-skills';
  readonly index: 0 | 1 | 2 | 3;
  readonly shortCode: '01' | '02' | '03' | '04';
  readonly filePath: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly summaryVi: string;
  readonly summaryEn: string;
  readonly content: string;
}

export const PROJECT_DOCS_CATALOG: readonly ProjectDocEntry[] = [
  {
    id: 'overview',
    index: 0,
    shortCode: '01',
    filePath: 'docs/01-project-overview.md',
    tabLabelVi: '01 Tổng Quan',
    tabLabelEn: '01 Overview',
    summaryVi: 'Bài toán Bãi Kem, 18 biệt thự, ROI & Living World 3D',
    summaryEn: 'Bai Kem Domain Problem, 18 Villas, ROI & Living World 3D',
    content: overviewDoc,
  },
  {
    id: 'user-guide',
    index: 1,
    shortCode: '02',
    filePath: 'docs/02-user-guide.md',
    tabLabelVi: '02 Hướng Dẫn',
    tabLabelEn: '02 User Guide',
    summaryVi: '4 pha hoạt cảnh, góc máy 3D, CAD & khóa giữ chỗ 72h (409)',
    summaryEn: '4 Living Phases, 3D Cameras, CAD & 72h Hold (409) Flows',
    content: userGuideDoc,
  },
  {
    id: 'tech-architecture',
    index: 2,
    shortCode: '03',
    filePath: 'docs/03-tech-architecture.md',
    tabLabelVi: '03 Công Nghệ',
    tabLabelEn: '03 Tech Stack',
    summaryVi: 'React 19, Three.js GLSL, .NET 10, SwiftShader 60 FPS & CSP',
    summaryEn: 'React 19, Three.js GLSL, .NET 10, SwiftShader 60 FPS & CSP',
    content: techArchitectureDoc,
  },
  {
    id: 'engineering-skills',
    index: 3,
    shortCode: '04',
    filePath: 'docs/04-engineering-skills.md',
    tabLabelVi: '04 Kỹ Năng',
    tabLabelEn: '04 Skills Matrix',
    summaryVi: 'Năng lực Solution Architect, 3D Shaders, Concurrency & QA',
    summaryEn: 'Solution Architect, 3D Shaders, Concurrency & QA Matrix',
    content: engineeringSkillsDoc,
  },
] as const;

export interface MarkdownSectionHeading {
  readonly id: string;
  readonly text: string;
  readonly level: 2 | 3;
}

type MarkdownListItem = {
  readonly text: string;
  readonly subItems: readonly string[];
};

type MarkdownBlock =
  | { readonly kind: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly text: string; readonly id: string }
  | { readonly kind: 'paragraph'; readonly text: string }
  | { readonly kind: 'blockquote'; readonly lines: readonly string[] }
  | { readonly kind: 'hr' }
  | { readonly kind: 'code'; readonly language: string; readonly code: string }
  | { readonly kind: 'list'; readonly ordered: boolean; readonly items: readonly MarkdownListItem[] }
  | { readonly kind: 'table'; readonly headers: readonly string[]; readonly rows: ReadonlyArray<readonly string[]> };

function slugifyHeading(text: string, ordinal: number): string {
  const base = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `doc-sec-${ordinal}-${base || 'section'}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function isSafeHref(raw: string): boolean {
  const trimmed = raw.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('#')
  );
}

/**
 * Pure React JSX inline Markdown parser supporting inline code, bold, italic,
 * and safe whitelisted links — strictly zero unsafe raw HTML injection sinks.
 */
function renderInlineNodes(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(text);
  let tokenIdx = 0;

  while (match !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-tok-${tokenIdx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="font-mono-num rounded-sm border px-1.5 py-0.5 text-[0.84em] font-medium"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--accent-terracotta)',
          }}
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--ink-primary)]">
          {renderInlineNodes(token.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-[var(--ink-secondary)]">
          {renderInlineNodes(token.slice(1, -1), `${key}-i`)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const external = linkMatch[2].startsWith('http');
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
            className="font-medium underline decoration-[var(--accent-brass)] underline-offset-2 hover:text-[var(--accent-terracotta)]"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }

    lastIdx = match.index + token.length;
    match = tokenRegex.exec(text);
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }

  return nodes;
}

export function parseMarkdownDocument(rawContent: string): {
  readonly blocks: readonly MarkdownBlock[];
  readonly headings: readonly MarkdownSectionHeading[];
} {
  const normalized = rawContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];
  const headings: MarkdownSectionHeading[] = [];
  let headingOrdinal = 0;

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. Fenced code block
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim() || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing fence
      blocks.push({ kind: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    // 2. Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      i += 1;
      continue;
    }

    // 3. ATX Heading (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text, ++headingOrdinal);
      blocks.push({ kind: 'heading', level, text, id });
      if (level === 2 || level === 3) {
        headings.push({ id, text, level });
      }
      i += 1;
      continue;
    }

    // 4. Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'blockquote', lines: quoteLines });
      continue;
    }

    // 5. GFM Pipe Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowTrimmed = lines[i].trim();
        if (!rowTrimmed || !rowTrimmed.includes('|')) break;
        rows.push(splitTableRow(rowTrimmed));
        i += 1;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    // 6. Ordered or Unordered List (with nested indented sub-items)
    const ulMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (ulMatch || olMatch) {
      const ordered = Boolean(olMatch);
      const items: { text: string; subItems: string[] }[] = [];

      while (i < lines.length) {
        const curRaw = lines[i];
        const curTrim = curRaw.trim();
        if (!curTrim) break;

        const isIndented = /^\s{2,}/.test(curRaw);
        const topMatch = ordered
          ? /^\d+\.\s+(.+)$/.exec(curTrim)
          : /^[-*]\s+(.+)$/.exec(curTrim);

        if (!isIndented && topMatch) {
          items.push({ text: topMatch[1].trim(), subItems: [] });
          i += 1;
        } else if (isIndented && items.length > 0) {
          const subMatch = /^(?:[-*]|\d+\.)\s+(.+)$/.exec(curTrim);
          items[items.length - 1].subItems.push(subMatch ? subMatch[1].trim() : curTrim);
          i += 1;
        } else {
          break;
        }
      }

      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    // 7. Paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const pTrim = lines[i].trim();
      if (
        !pTrim ||
        pTrim.startsWith('```') ||
        pTrim.startsWith('>') ||
        /^(#{1,4})\s+/.test(pTrim) ||
        /^(-{3,}|\*{3,})$/.test(pTrim) ||
        /^[-*]\s+/.test(pTrim) ||
        /^\d+\.\s+/.test(pTrim) ||
        (pTrim.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(pTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ kind: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return { blocks, headings };
}

export interface ProjectDocsDrawerProps {
  readonly open: boolean;
  readonly locale: Locale;
  readonly onClose: () => void;
}

export const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({
  open,
  locale,
  onClose,
}) => {
  const [activeTabIndex, setActiveTabIndex] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const isVi = locale === 'vi';

  const activeDoc = PROJECT_DOCS_CATALOG[activeTabIndex] ?? PROJECT_DOCS_CATALOG[0];

  const parsed = useMemo(() => parseMarkdownDocument(activeDoc.content), [activeDoc.content]);
  const topSections = useMemo(
    () => parsed.headings.filter((h) => h.level === 2),
    [parsed.headings],
  );
  const lineCount = useMemo(
    () => activeDoc.content.replace(/\r\n/g, '\n').split('\n').length,
    [activeDoc.content],
  );
  const byteSizeKb = useMemo(
    () => (new TextEncoder().encode(activeDoc.content).length / 1024).toFixed(1),
    [activeDoc.content],
  );

  // Dispatch WebGL pause event whenever drawer opens/closes so background 3D uses 0% GPU while reading
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: open } }),
    );
    return () => {
      if (open) {
        window.dispatchEvent(
          new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }),
        );
      }
    };
  }, [open]);

  // Escape key close
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Reset scroll position when switching tabs
  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [activeTabIndex]);

  if (!open) return null;

  const handleCopyMarkdown = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(activeDoc.content);
      } else {
        const ta = document.createElement('textarea');
        ta.value = activeDoc.content;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopiedId(activeDoc.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === activeDoc.id ? null : cur)), 2000);
    } catch {
      // ignore restricted clipboard environments
    }
  };

  const handleJumpSection = (sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#060D16]/78 p-2 backdrop-blur-[2px] sm:p-5"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-docs-drawer-title"
        data-testid="project-docs-drawer"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[90vh] max-h-[820px] w-full max-w-[1140px] flex-col overflow-hidden rounded-sm border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--ink-primary)',
        }}
      >
        {/* Obsidian Architectural Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/12 bg-[#0B1622] px-4 py-3 text-[#FAF7F2] sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-[#E4BD6F]/45 bg-[#E4BD6F]/14 text-[#E4BD6F]">
              <FileTextIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="font-mono-num truncate text-[9.5px] font-semibold tracking-[0.16em] text-[#E4BD6F] uppercase">
                AURELIA PHU QUOC v6.0 · {isVi ? 'HỒ SƠ KỸ THUẬT & TÀI LIỆU DỰ ÁN' : 'ENGINEERING DOSSIER & DOCS'}
              </div>
              <h2
                id="project-docs-drawer-title"
                className="font-display truncate text-lg leading-tight font-semibold text-[#FAF7F2] sm:text-xl"
              >
                {isVi ? activeDoc.summaryVi : activeDoc.summaryEn}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className="font-mono-num inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-white/20 bg-white/8 px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#FAF7F2] uppercase transition-colors hover:border-[#E4BD6F] hover:text-[#E4BD6F]"
            >
              {copiedId === activeDoc.id ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5 text-[#34D399]" />
                  <span className="text-[#6EE7B7]">{isVi ? 'ĐÃ SAO CHÉP' : 'COPIED'}</span>
                </>
              ) : (
                <>
                  <CopyIcon className="h-3.5 w-3.5" />
                  <span>{isVi ? 'SAO CHÉP MD' : 'COPY MD'}</span>
                </>
              )}
            </button>

            <span className="font-mono-num hidden rounded-sm border border-white/15 px-1.5 py-1 text-[9.5px] text-[#94A3B8] sm:inline-block">
              ESC
            </span>

            <button
              type="button"
              onClick={onClose}
              aria-label={isVi ? 'Đóng trình đọc tài liệu' : 'Close documentation reader'}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border border-white/20 bg-white/6 text-[#FAF7F2] transition-colors hover:border-[#E4BD6F] hover:text-[#E4BD6F]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 4 Standalone Markdown Document Tabs */}
        <div
          role="tablist"
          aria-label={isVi ? 'Danh mục 4 tài liệu dự án' : '4 Project Documentation Chapters'}
          className="grid shrink-0 grid-cols-2 gap-1.5 border-b bg-[#101E2E] px-3 py-2 sm:grid-cols-4 sm:px-6"
          style={{ borderColor: 'rgba(228, 189, 111, 0.22)' }}
        >
          {PROJECT_DOCS_CATALOG.map((doc) => {
            const active = doc.index === activeTabIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`project-docs-tab-${doc.index}`}
                onClick={() => setActiveTabIndex(doc.index)}
                className="font-mono-num flex cursor-pointer items-center justify-between gap-1.5 rounded-sm border px-2.5 py-1.5 text-left text-[10.5px] font-semibold tracking-[0.06em] uppercase transition-colors"
                style={{
                  borderColor: active ? '#E4BD6F' : 'rgba(255, 255, 255, 0.14)',
                  backgroundColor: active ? '#E4BD6F' : 'rgba(255, 255, 255, 0.04)',
                  color: active ? '#0B1622' : '#E2E8F0',
                }}
              >
                <span className="truncate">{isVi ? doc.tabLabelVi : doc.tabLabelEn}</span>
                <span
                  className="hidden shrink-0 rounded-sm px-1 py-0.5 text-[8.5px] font-bold xl:inline-block"
                  style={{
                    backgroundColor: active ? 'rgba(11, 22, 34, 0.14)' : 'rgba(228, 189, 111, 0.16)',
                    color: active ? '#0B1622' : '#E4BD6F',
                  }}
                >
                  .MD
                </span>
              </button>
            );
          })}
        </div>

        {/* Body: Left Section Quick-Jump Outline + Right Scrollable Markdown Pane */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside
            aria-label={isVi ? 'Mục lục nhanh' : 'Quick section navigation'}
            className="hidden w-[240px] shrink-0 flex-col justify-between overflow-y-auto border-r p-4 lg:flex"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div>
              <div className="font-mono-num text-[9.5px] font-bold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                {isVi ? 'CHUYỂN NHANH MỤC' : 'QUICK SECTION JUMP'}
              </div>
              <nav className="mt-2.5 flex flex-col gap-1">
                {topSections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => handleJumpSection(sec.id)}
                    className="cursor-pointer rounded-sm border border-transparent px-2 py-1.5 text-left text-[11.5px] leading-snug font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
                  >
                    {sec.text.replace(/`/g, '')}
                  </button>
                ))}
              </nav>
            </div>

            <div
              className="mt-6 rounded-sm border p-3 text-[10.5px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="font-mono-num text-[9px] font-bold tracking-[0.12em] text-[var(--accent-terracotta)] uppercase">
                {isVi ? 'TỆP NGUỒN ĐỘC LẬP' : 'STANDALONE SOURCE FILE'}
              </div>
              <div className="font-mono-num mt-1 break-all text-[10px] font-semibold text-[var(--ink-primary)]">
                {activeDoc.filePath}
              </div>
              <div className="font-mono-num mt-1.5 flex items-center justify-between text-[9.5px] text-[var(--ink-muted)]">
                <span>{lineCount} lines</span>
                <span>{byteSizeKb} KB</span>
              </div>
              <div className="font-mono-num mt-1.5 text-[9px] text-[var(--accent-sage)]">
                {isVi ? 'WebGL nền: Tạm dừng (0% GPU)' : 'Bg WebGL: Paused (0% GPU)'}
              </div>
            </div>
          </aside>

          {/* Main Pure-React JSX Markdown Reading Pane */}
          <article
            ref={scrollBodyRef}
            className="scroll-contain min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            {/* Mobile compact file strip */}
            <div
              className="font-mono-num mb-4 flex items-center justify-between gap-2 rounded-sm border px-3 py-1.5 text-[10px] lg:hidden"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <span className="truncate font-semibold">{activeDoc.filePath}</span>
              <span className="shrink-0">{byteSizeKb} KB</span>
            </div>

            <div className="mx-auto max-w-[780px] space-y-4 text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
              {parsed.blocks.map((block, bIdx) => {
                const blockKey = `${activeDoc.id}-b-${bIdx}`;

                if (block.kind === 'heading') {
                  if (block.level === 1) {
                    return (
                      <h1
                        key={blockKey}
                        id={block.id}
                        className="font-display border-b pb-2.5 text-2xl leading-tight font-semibold text-[var(--ink-primary)] sm:text-[28px]"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {renderInlineNodes(block.text, blockKey)}
                      </h1>
                    );
                  }
                  if (block.level === 2) {
                    return (
                      <h2
                        key={blockKey}
                        id={block.id}
                        className="font-display scroll-mt-4 border-b pt-3 pb-1.5 text-xl leading-snug font-semibold text-[var(--ink-primary)] sm:text-[22px]"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {renderInlineNodes(block.text, blockKey)}
                      </h2>
                    );
                  }
                  if (block.level === 3) {
                    return (
                      <h3
                        key={blockKey}
                        id={block.id}
                        className="pt-1.5 text-[15px] font-semibold tracking-[0.01em] text-[var(--ink-primary)]"
                      >
                        {renderInlineNodes(block.text, blockKey)}
                      </h3>
                    );
                  }
                  return (
                    <h4
                      key={blockKey}
                      id={block.id}
                      className="font-mono-num pt-1 text-xs font-bold tracking-[0.1em] text-[var(--accent-terracotta)] uppercase"
                    >
                      {renderInlineNodes(block.text, blockKey)}
                    </h4>
                  );
                }

                if (block.kind === 'hr') {
                  return (
                    <hr
                      key={blockKey}
                      className="my-3 border-t"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    />
                  );
                }

                if (block.kind === 'blockquote') {
                  return (
                    <blockquote
                      key={blockKey}
                      className="rounded-r-sm border-l-3 px-4 py-2.5 text-[13px] leading-relaxed text-[var(--ink-primary)]"
                      style={{
                        borderColor: 'var(--accent-brass)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      {block.lines.map((qLine, qIdx) => (
                        <p key={`${blockKey}-q-${qIdx}`} className={qIdx > 0 ? 'mt-1.5' : undefined}>
                          {renderInlineNodes(qLine, `${blockKey}-q-${qIdx}`)}
                        </p>
                      ))}
                    </blockquote>
                  );
                }

                if (block.kind === 'code') {
                  return (
                    <div
                      key={blockKey}
                      className="overflow-hidden rounded-sm border"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <div className="font-mono-num flex items-center justify-between border-b border-white/10 bg-[#0B1622] px-3 py-1 text-[9.5px] font-semibold tracking-[0.12em] text-[#E4BD6F] uppercase">
                        <span>{block.language}</span>
                        <span className="text-[#94A3B8]">READ-ONLY SPEC</span>
                      </div>
                      <pre className="font-mono-num overflow-x-auto bg-[#0F1B29] p-3.5 text-[11.5px] leading-relaxed text-[#E2E8F0]">
                        <code>{block.code}</code>
                      </pre>
                    </div>
                  );
                }

                if (block.kind === 'table') {
                  return (
                    <div
                      key={blockKey}
                      className="overflow-x-auto rounded-sm border"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <table className="w-full border-collapse text-left text-[12px]">
                        <thead>
                          <tr style={{ backgroundColor: 'var(--bg-elevated)' }}>
                            {block.headers.map((header, hIdx) => (
                              <th
                                key={`${blockKey}-th-${hIdx}`}
                                className="border-b px-3 py-2 font-semibold text-[var(--ink-primary)]"
                                style={{ borderColor: 'var(--border-strong)' }}
                              >
                                {renderInlineNodes(header, `${blockKey}-th-${hIdx}`)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr
                              key={`${blockKey}-tr-${rIdx}`}
                              style={{
                                backgroundColor:
                                  rIdx % 2 === 1 ? 'var(--bg-canvas)' : 'var(--bg-surface)',
                              }}
                            >
                              {row.map((cell, cIdx) => (
                                <td
                                  key={`${blockKey}-td-${rIdx}-${cIdx}`}
                                  className="border-b px-3 py-2 align-top text-[var(--ink-secondary)]"
                                  style={{ borderColor: 'var(--border-hairline)' }}
                                >
                                  {renderInlineNodes(cell, `${blockKey}-td-${rIdx}-${cIdx}`)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }

                if (block.kind === 'list') {
                  const ListTag = block.ordered ? 'ol' : 'ul';
                  return (
                    <ListTag
                      key={blockKey}
                      className={`space-y-2 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'}`}
                    >
                      {block.items.map((item, lIdx) => (
                        <li
                          key={`${blockKey}-li-${lIdx}`}
                          className="pl-0.5 leading-relaxed text-[var(--ink-secondary)] marker:font-semibold marker:text-[var(--accent-terracotta)]"
                        >
                          <span>{renderInlineNodes(item.text, `${blockKey}-li-${lIdx}`)}</span>
                          {item.subItems.length > 0 && (
                            <ul className="mt-1.5 list-disc space-y-1 pl-5">
                              {item.subItems.map((sub, sIdx) => (
                                <li
                                  key={`${blockKey}-sub-${lIdx}-${sIdx}`}
                                  className="text-[12.5px] leading-relaxed text-[var(--ink-secondary)] marker:text-[var(--accent-brass)]"
                                >
                                  {renderInlineNodes(sub, `${blockKey}-sub-${lIdx}-${sIdx}`)}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ListTag>
                  );
                }

                return (
                  <p key={blockKey} className="leading-relaxed text-[var(--ink-secondary)]">
                    {renderInlineNodes(block.text, blockKey)}
                  </p>
                );
              })}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};

export default ProjectDocsDrawer;
