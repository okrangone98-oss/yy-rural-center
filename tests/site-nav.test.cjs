const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../assets/js/site-nav.js'), 'utf8');

function makeClassList() {
  const set = new Set();
  return {
    add: name => set.add(name),
    remove: name => set.delete(name),
    contains: name => set.has(name),
    toggle(name, force) {
      const on = force === undefined ? !set.has(name) : !!force;
      if (on) set.add(name); else set.delete(name);
      return on;
    },
  };
}

function makeTrigger({ home = false, href = 'index.html#home' } = {}) {
  const attrs = { 'aria-expanded': 'false', 'aria-controls': home ? 'home-menu' : 'archive-menu' };
  if (href) attrs['data-href'] = href;
  if (home) attrs['data-nav-home'] = '';
  const handlers = {};
  return {
    handlers,
    attrs,
    classList: makeClassList(),
    getAttribute: name => (name in attrs ? attrs[name] : null),
    hasAttribute: name => name in attrs,
    setAttribute: (name, value) => { attrs[name] = String(value); },
    removeAttribute: name => { delete attrs[name]; },
    addEventListener: (name, listener) => { handlers[name] = listener; },
    blur() {},
    focus() {},
    click(event = {}) { handlers.click({ preventDefault() {}, stopPropagation() {}, ...event }); },
  };
}

function makeDropdown(options = {}) {
  const trigger = makeTrigger(options);
  const dropdown = {
    trigger,
    classList: makeClassList(),
    handlers: {},
    querySelector: selector => (selector === ':scope > .dropdown-trigger' ? trigger : null),
    querySelectorAll: () => [],
    addEventListener: (name, listener) => { dropdown.handlers[name] = listener; },
    contains: element => element === trigger || element === dropdown,
  };
  return dropdown;
}

function setup({ mobile = false, pathname = '/', reduceMotion = false } = {}) {
  const home = makeDropdown({ home: true, href: 'index.html#home' });
  const archive = makeDropdown({ home: false, href: null });
  const dropdowns = [home, archive];

  const nav = {
    classList: makeClassList(),
    querySelectorAll: () => [],
    contains: element => dropdowns.some(dropdown => dropdown.contains(element)),
  };

  const button = {
    attrs: {},
    setAttribute: (name, value) => { button.attrs[name] = String(value); },
    addEventListener: (name, listener) => { button.handlers[name] = listener; },
    handlers: {},
  };
  button.handlers = {};
  const documentHandlers = {};
  const windowHandlers = {};
  const scrolled = [];
  const replaced = [];
  const location = { pathname, hash: '', href: '' };

  const document = {
    readyState: 'complete',
    activeElement: null,
    querySelector: selector => (selector === '.nav-links' ? nav : null),
    querySelectorAll: selector => (selector === '.nav-links .dropdown' ? dropdowns : []),
    getElementById: id => (id === 'mobile-menu-btn' ? button : null),
    addEventListener: (name, listener) => { documentHandlers[name] = listener; },
  };

  const window = {
    location,
    history: { replaceState: (state, title, hash) => { replaced.push(hash); location.hash = hash; } },
    scrollTo: (...args) => { scrolled.push(args); },
    requestAnimationFrame: listener => listener(),
    addEventListener: (name, listener) => { windowHandlers[name] = listener; },
    matchMedia: query => ({
      matches: query.includes('max-width') ? mobile : (query.includes('prefers-reduced-motion') ? reduceMotion : false),
    }),
  };

  vm.runInNewContext(source, { document, window, Array });

  return { home, archive, nav, button, scrolled, replaced, location, documentHandlers };
}

test('데스크톱: 홈을 클릭하면 대문(index.html#home)으로 이동합니다', () => {
  const f = setup({ mobile: false, pathname: '/notice.html' });
  f.home.classList.add('is-open');
  f.home.trigger.click();

  assert.equal(f.location.href, 'index.html#home');
  assert.equal(f.home.classList.contains('is-open'), false);
  assert.equal(f.home.trigger.attrs['aria-expanded'], 'false');
});

test('데스크톱: 홈 페이지에서 홈을 클릭하면 맨 위 대문으로 스크롤합니다', () => {
  const f = setup({ mobile: false, pathname: '/' });
  f.home.trigger.click();

  assert.equal(f.location.href, '');
  assert.equal(f.scrolled.length, 1);
  assert.equal(f.scrolled[0][0].top, 0);
  assert.equal(f.replaced[0], '#home');
});

test('데스크톱: /index.html 경로도 홈 페이지로 봅니다', () => {
  const f = setup({ mobile: false, pathname: '/index.html' });
  f.home.trigger.click();

  assert.equal(f.location.href, '');
  assert.equal(f.scrolled.length, 1);
});

test('모바일: 홈 첫 탭은 하위 메뉴를 열고 이동하지 않습니다', () => {
  const f = setup({ mobile: true, pathname: '/notice.html' });
  f.home.trigger.click();

  assert.equal(f.location.href, '');
  assert.equal(f.home.classList.contains('is-open'), true);
  assert.equal(f.home.trigger.attrs['aria-expanded'], 'true');
});

test('모바일: 열린 상태에서 홈을 다시 탭하면 대문으로 이동합니다', () => {
  const f = setup({ mobile: true, pathname: '/notice.html' });
  f.home.trigger.click();
  assert.equal(f.location.href, '');

  f.home.trigger.click();
  assert.equal(f.location.href, 'index.html#home');
  assert.equal(f.home.classList.contains('is-open'), false);
});

test('모바일: 홈 페이지에서는 메뉴를 닫고 최상단 대문으로 이동합니다', () => {
  const f = setup({ mobile: true, pathname: '/' });
  f.nav.classList.add('is-mobile-open');
  f.home.trigger.click();
  f.home.trigger.click();

  assert.equal(f.location.href, '');
  assert.equal(f.nav.classList.contains('is-mobile-open'), false);
  assert.equal(f.scrolled.length, 1);
  assert.equal(f.scrolled[0][0].top, 0);
  assert.equal(f.button.attrs['aria-label'], '메뉴 열기');
});

test('모바일: 홈 이외의 드롭다운은 기존처럼 열고 닫습니다', () => {
  const f = setup({ mobile: true, pathname: '/notice.html' });
  f.archive.trigger.click();
  assert.equal(f.archive.classList.contains('is-open'), true);
  assert.equal(f.location.href, '');

  f.archive.trigger.click();
  assert.equal(f.archive.classList.contains('is-open'), false);
  assert.equal(f.location.href, '');
});

test('모바일: 홈을 열면 다른 드롭다운은 닫힙니다', () => {
  const f = setup({ mobile: true, pathname: '/notice.html' });
  f.archive.trigger.click();
  f.home.trigger.click();

  assert.equal(f.archive.classList.contains('is-open'), false);
  assert.equal(f.home.classList.contains('is-open'), true);
});

test('data-nav-home 이 없어도 aria-controls="home-menu" 로 홈을 알아봅니다', () => {
  const f = setup({ mobile: false, pathname: '/qna.html' });
  delete f.home.trigger.attrs['data-nav-home'];
  f.home.trigger.click();

  assert.equal(f.location.href, 'index.html#home');
});

test('모션 줄이기 설정에서는 즉시 최상단으로 이동합니다', () => {
  const f = setup({ mobile: false, pathname: '/', reduceMotion: true });
  f.home.trigger.click();

  assert.deepEqual(f.scrolled[0], [0, 0]);
});
