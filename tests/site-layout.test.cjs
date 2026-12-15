const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

// <script>/<style> 안의 문자열은 태그가 아니므로 잘라낸 뒤 태그 짝을 검사한다.
function tags(html) {
  const keepLines = (text) => text.replace(/[^\n]/g, '');
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, keepLines)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) => `<script></script>${keepLines(m)}`)
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (m) => `<style></style>${keepLines(m)}`);
  const out = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(stripped))) {
    const [, closing, rawName, attrs, selfClose] = m;
    const name = rawName.toLowerCase();
    if (VOID.has(name) || selfClose) continue;
    out.push({ closing: closing === '/', name, attrs, line: stripped.slice(0, m.index).split('\n').length });
  }
  return out;
}

function unclosedElements(html) {
  const stack = [];
  const problems = [];
  for (const tag of tags(html)) {
    if (!tag.closing) {
      stack.push(tag);
      continue;
    }
    const top = stack[stack.length - 1];
    if (top && top.name === tag.name) {
      stack.pop();
      continue;
    }
    const match = stack.map((t) => t.name).lastIndexOf(tag.name);
    if (match === -1) {
      problems.push(`</${tag.name}> at line ${tag.line} has no opening tag`);
      continue;
    }
    const skipped = stack.slice(match + 1).map((t) => `<${t.name}> line ${t.line}`);
    problems.push(`</${tag.name}> at line ${tag.line} closes over unclosed ${skipped.join(', ')}`);
    stack.length = match;
  }
  for (const t of stack) problems.push(`<${t.name}> at line ${t.line} is never closed`);
  return problems;
}

test('index.html has balanced container tags (#teachers section and dialogs stay siblings)', () => {
  const problems = unclosedElements(read('index.html'));
  assert.deepEqual(problems, []);
});

test('all top-level pages have balanced container tags', () => {
  for (const page of ['teacher_detail.html', 'notice.html', 'qna.html', 'videos.html', 'video-detail.html']) {
    assert.deepEqual(unclosedElements(read(page)), [], `${page} has unbalanced tags`);
  }
});

test('footer logos never exceed their column on mobile', () => {
  const html = read('index.html');
  const rules = [...html.matchAll(/\.footer-logos img(\.[a-z-]+)?\s*\{([^}]*)\}/g)]
    .map((m) => ({ selector: `.footer-logos img${m[1] || ''}`, body: m[2] }));
  assert.ok(rules.length >= 4, 'footer logo rules are missing');
  for (const rule of rules) {
    const maxWidth = /max-width:\s*([^;]+);/.exec(rule.body);
    assert.ok(maxWidth, `${rule.selector} has no max-width`);
    // 고정 px만 두면 좁은 화면에서 로고가 자기 칸을 넘어 페이지를 밀어낸다.
    assert.match(
      maxWidth[1].trim(),
      /min\(\s*100%\s*,/,
      `${rule.selector} max-width must be capped by 100% of its column (got ${maxWidth[1].trim()})`,
    );
  }
});
