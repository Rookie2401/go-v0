// The Privacy Policy is in force (2026-12-08): it may not read as a draft or carry a blank, the figures it states must be the
// service's own, and its public page (scripts/legal-page.mjs) is the same text as plain HTML with nothing in it that can run.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECURITY_LOG_RETENTION_DAYS, SESSION_RETENTION_DAYS } from '../../packages/repository-service/src/purge';
import { SESSION_TTL_MS } from '../../packages/repository-service/src/handler';
// @ts-expect-error a plain .mjs build script, without types
import { POLICY_SOURCE, markdownToHtml, renderLegalPage } from '../../scripts/legal-page.mjs';

const policy = fs.readFileSync(POLICY_SOURCE as string, 'utf8');

describe('the Privacy Policy text', () => {
  it('is not a draft and has no blank left to fill in', () => {
    expect(policy).not.toMatch(/\bDRAFT\b|not in force|Review notes for the owner/i);
    // a square bracket is only ever the text of a link
    const brackets = policy.match(/\[[^\]]*\](?!\()/g) ?? [];
    expect(brackets).toEqual([]);
    expect(policy).toMatch(/^In force from \d{1,2} \w+ \d{4}\./m);
  });

  it('names who is responsible and how to reach them, in both places', () => {
    const contact = /[\w.]+@[\w.]+\.\w+/g;
    const addresses = new Set(policy.match(contact));
    expect(addresses.size).toBe(1);
    expect(policy.match(contact)!.length).toBe(2);
    expect(policy).toContain('## Who is responsible');
    expect(policy).toContain('## Contact');
  });

  it('states the periods the service really keeps to', () => {
    expect(policy).toContain(`Sessions** expire after ${SESSION_TTL_MS / 86_400_000} days`);
    expect(policy).toContain(`removed ${SESSION_RETENTION_DAYS} days later`);
    expect(policy).toContain(`up to ${SECURITY_LOG_RETENTION_DAYS} days`);
    expect(policy).toContain('14-day grace period');
  });

  it('keeps the sections the apps and the store listing rely on', () => {
    for (const heading of ['The short version', 'What is kept on your device', 'The browser extension', 'What the sync service keeps, if you create an account', 'What is shared', 'How long we keep things', 'Your rights', 'Children', 'Changes']) {
      expect(policy).toContain(`## ${heading}`);
    }
    expect(policy).toContain('CC BY-SA 4.0');
  });
});

describe('the public page', () => {
  const page = renderLegalPage(policy) as string;

  it('is the whole policy as plain HTML', () => {
    expect(page.startsWith('<!doctype html>')).toBe(true);
    expect(page).toContain('<h1>Privacy Policy</h1>');
    expect((page.match(/<h2>/g) ?? []).length).toBe((policy.match(/^## /gm) ?? []).length);
    expect((page.match(/<li>/g) ?? []).length).toBe((policy.match(/^- /gm) ?? []).length);
    expect(page).toContain('<strong>14-day grace period</strong>');
    expect(page).not.toContain('**');
  });

  it('holds nothing that runs or is fetched', () => {
    expect(page).not.toMatch(/<script|<img|<iframe|<link|@import|url\(/i);
    for (const href of page.match(/href="[^"]*"/g) ?? []) expect(href).toMatch(/^href="https:\/\//);
  });

  it('escapes what it is given', () => {
    const html = markdownToHtml('A <b>tag</b> & a [link](javascript:alert(1)) and [one](https://example.org/a?b=1&c=2).') as string;
    expect(html).toBe('<p>A &lt;b&gt;tag&lt;/b&gt; &amp; a link) and <a href="https://example.org/a?b=1&amp;c=2">one</a>.</p>');
  });
});
