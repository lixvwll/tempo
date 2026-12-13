const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

function loadWorker(caches) {
  const handlers = {};
  const self = {
    addEventListener(type, handler) { handlers[type] = handler; },
    skipWaiting() {},
    clients: { claim() {} },
  };
  runInNewContext(readFileSync(join(__dirname, '../sw.js'), 'utf8'), { self, caches });
  return async type => {
    const pending = [];
    handlers[type]({ waitUntil: promise => pending.push(promise) });
    await Promise.all(pending);
  };
}

test('В кэше есть все локальные скрипты и стили страницы, пути существуют', async () => {
  const paths = new Set();
  const fire = loadWorker({
    async open() { return { addAll: urls => urls.forEach(url => paths.add(url)) }; },
  });
  await fire('install');
  assert.ok(paths.has('/tempo/'));
  for (const url of paths) {
    assert.ok(url.startsWith('/tempo/'));
    const file = url.slice('/tempo/'.length) || 'index.html';
    assert.ok(statSync(join(__dirname, '..', file)).isFile(), file);
  }
  const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
  for (const [, file] of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) {
    assert.ok(paths.has('/tempo/' + file), file);
  }
});

test('При обновлении Tempo удаляет только свои старые кэши', async () => {
  const deleted = [];
  let active;
  const fire = loadWorker({
    async open(name) { active = name; return { addAll() {} }; },
    async keys() { return [active, 'tempo-v2.10', 'tempo-ai-old', 'school-site-v3', 'tempo-videos']; },
    async delete(name) { deleted.push(name); },
  });
  await fire('install');
  await fire('activate');
  assert.deepEqual(deleted.sort(), ['tempo-ai-old', 'tempo-v2.10']);
});
