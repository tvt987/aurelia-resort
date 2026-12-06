import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PROJECT_DOCS_CATALOG,
  parseMarkdownDocument,
} from '../ProjectDocsDrawer';

const FORBIDDEN_EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
const FORBIDDEN_RAW_HTML_RE =
  /<\s*(script|iframe|object|embed|style|img|svg|div|span|form|input)\b|on(?:error|load|click)\s*=|javascript:/i;

describe('Aurelia Phu Quoc v6.0 — 4-File Project Documentation Dossier', () => {
  it('loads all 4 standalone markdown docs non-empty with exact file paths', () => {
    expect(PROJECT_DOCS_CATALOG).toHaveLength(4);
    expect(PROJECT_DOCS_CATALOG.map((d) => d.filePath)).toEqual([
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md',
    ]);

    for (const doc of PROJECT_DOCS_CATALOG) {
      expect(doc.content.trim().length).toBeGreaterThan(2000);
      expect(doc.tabLabelVi.length).toBeGreaterThan(3);
      expect(doc.tabLabelEn.length).toBeGreaterThan(3);
    }
  });

  it('contains factual codebase-grounded sections across all 4 chapters', () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS_CATALOG;

    // 01 Project Overview
    expect(overview.content).toContain('Aurelia Phu Quoc');
    expect(overview.content).toContain('18');
    expect(overview.content).toContain('Aurelia Sovereign');
    expect(overview.content).toContain('18%');

    // 02 User Guide (Living World 4 phases + 18 villas + 72h 409 lock)
    expect(guide.content).toContain('Yacht Arrival');
    expect(guide.content).toContain('VIP Welcome');
    expect(guide.content).toContain('Infinity Pool');
    expect(guide.content).toContain('Lantern Gala');
    expect(guide.content).toContain('V-01');
    expect(guide.content).toContain('V-18');
    expect(guide.content).toContain('409');
    expect(guide.content).toContain('Idempotency-Key');

    // 03 Tech Stack & Architecture
    expect(arch.content).toContain('19.0.0');
    expect(arch.content).toContain('0.187.0');
    expect(arch.content).toContain('.NET 10');
    expect(arch.content).toContain('balanced-swiftshader');
    expect(arch.content).toContain('0 PointLights');
    expect(arch.content).toContain('Content-Security-Policy');
    expect(arch.content).toContain('tvt:pause-bg-webgl');

    // 04 Engineering Skills Matrix
    expect(skills.content).toContain('System.Threading.Lock');
    expect(skills.content).toContain('WaterFresnelGLSL');
    expect(skills.content).toContain('golden_vectors.json');
    expect(skills.content).toContain('StudioStageRuntime');
  });

  it('enforces zero UI emojis, zero dingbats, and zero raw HTML injection tags in all 4 docs', () => {
    for (const doc of PROJECT_DOCS_CATALOG) {
      expect(
        FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(doc.content),
        `Emoji/dingbat found in ${doc.filePath}`,
      ).toBe(false);
      expect(
        FORBIDDEN_RAW_HTML_RE.test(doc.content),
        `Raw HTML or unsafe URI found in ${doc.filePath}`,
      ).toBe(false);
    }
  });

  it('parses structured headings, tables, lists, and code blocks cleanly via pure React JSX parser', () => {
    for (const doc of PROJECT_DOCS_CATALOG) {
      const parsed = parseMarkdownDocument(doc.content);
      const h1 = parsed.blocks.filter((b) => b.kind === 'heading' && b.level === 1);
      const h2 = parsed.headings.filter((h) => h.level === 2);
      expect(h1.length).toBeGreaterThanOrEqual(1);
      expect(h2.length).toBeGreaterThanOrEqual(4);
      expect(parsed.blocks.some((b) => b.kind === 'table' || b.kind === 'list')).toBe(true);
    }
  });

  it('enforces zero unsafe DOM sinks and zero emojis inside ProjectDocsDrawer.tsx', () => {
    const componentPath = resolve(process.cwd(), 'src/components/ProjectDocsDrawer.tsx');
    const source = readFileSync(componentPath, 'utf-8');
    expect(source).not.toContain('dangerously' + 'SetInnerHTML');
    expect(source).not.toContain('.inner' + 'HTML');
    expect(source).not.toMatch(/\beval\s*\(/);
    expect(FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(source)).toBe(false);
    expect(source).toContain('tvt:pause-bg-webgl');
  });
});
