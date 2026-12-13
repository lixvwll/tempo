// Запуск с Node.js 24 из каталога tests: npm ci && npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInContext } = require('node:vm');
const { JSDOM, VirtualConsole } = require('jsdom');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');

function openApp(t, skip = true) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error.cause || error));
  const dom = new JSDOM(read('index.html'), {
    url: 'https://example.test/tempo/',
    pretendToBeVisual: true,
    runScripts: 'dangerously',
    virtualConsole,
  });
  const { window } = dom;
  const $ = selector => window.document.querySelector(selector);
  t.after(() => {
    window.close();
    assert.deepEqual(errors, []);
  });
  // Загружаем локальные скрипты в порядке из index.html, без HTTP и service worker.
  for (const script of window.document.querySelectorAll('script[src]')) {
    const filename = script.getAttribute('src');
    runInContext(read(filename), dom.getInternalVMContext(), { filename });
  }
  $('#welcome-name').value = 'Тест';
  $('#screen-welcome .wb-primary').click();
  if (skip) $('.onb-skip').click();
  const today = window.todayKey();
  const data = () => JSON.parse(window.localStorage.getItem('tempo_data_v1'));
  return { window, $, today, data };
}

test('Обычный режим пропускает пары и показывает четыре карточки', t => {
  const { $, window, data } = openApp(t, false);
  assert.match($('#onb-box').textContent, /Ты учишься/);
  $('#onb-box .wb-secondary').click();
  $('.onb-skip').click();
  assert.equal(window.document.querySelectorAll('.onb-pts-card').length, 4);
  assert.doesNotMatch($('#onb-box').textContent, /пар[ыу]/);
  $('.onb-action').click();
  assert.equal(data().dayGoal, 30);
  window.navTo('settings');
  assert.doesNotMatch($('#ms-settings').textContent, /Каникулы|Расписание пар|Прогул пары/);
  $('.study-switch').click();
  assert.match($('#ms-settings').textContent, /Расписание пар/);
  assert.equal(data().dayGoal, 40);
});

test('Режим учёбы сохраняет пары, отметки, баланс и ручную цель при переключении', t => {
  const { $, window, data, today } = openApp(t, false);
  $('.onb-action').click();
  $('.onb-skip').click();
  window.onbSelectDow(window.dayOfWeek());
  $('#onb-lec-name').value = 'Веб-разработка';
  window.onbAddLecture();
  $('.onb-action').click();
  assert.equal(window.document.querySelectorAll('.onb-pts-card').length, 6);
  $('.onb-action').click();
  assert.equal(data().dayGoal, 40);
  window.navTo('schedule');
  const id = window.getDayEvents(today)[0].id;
  $('.done-btn').click();
  const balance = data().points;
  window.navTo('settings');
  window.setDayGoal(50);
  $('.study-switch').click();
  assert.equal(window.getDayEvents(today).length, 0);
  assert.equal(window.st2Tasks(today).l, 0);
  window.markSkip(id, true);
  assert.equal(data().points, balance);
  assert.equal(window.loadData().studyMode, false);
  $('.study-switch').click();
  assert.equal(window.getDayEvents(today)[0].done, true);
  assert.equal(window.st2Tasks(today).l, 1);
  assert.equal(data().dayGoal, 50);
});

test('Старое сохранение сохраняет режим учёбы и цель', t => {
  const { window, data } = openApp(t);
  const old = data();
  delete old.studyMode;
  delete old.customDayGoal;
  old.dayGoal = 70;
  const migrated = window.migrateData(old);
  assert.equal(migrated.studyMode, true);
  assert.equal(migrated.customDayGoal, true);
  assert.equal(migrated.dayGoal, 70);
});

function addTask($, name, start = '') {
  $('.atb-btn').click();
  $('#tf-name').value = name;
  $('#tf-start').value = start;
  $('#panel .pf-save').click();
}

test('С главной новое дело сохраняется на сегодня после просмотра другого дня', t => {
  const { $, today, data } = openApp(t);
  $('#bottom-nav [data-screen="schedule"]').click();
  $('.day-arrow').click();
  $('#bottom-nav [data-screen="home"]').click();
  $('.jy-empty').click();
  assert.equal($('.day-current-name').textContent, 'сегодня');
  assert.equal($('#tf-name').labels[0].textContent, 'Название');
  assert.equal($('#tf-start').getAttribute('aria-label'), 'Время начала');
  assert.equal($('#tf-end').getAttribute('aria-label'), 'Время окончания');
  $('#tf-name').value = 'Практика CSS';
  $('#panel .pf-save').click();
  assert.equal(Object.values(data().tasks[today])[0].name, 'Практика CSS');
});

test('«Ещё» показывает все дела за сегодня, обычная вкладка сохраняет выбранную дату', t => {
  const { $, window, today } = openApp(t);
  window.navTo('schedule');
  // Идентификаторы дел строятся из Date.now(). Разделяем быстрые клики.
  let timestamp = window.Date.now();
  t.mock.method(window.Date, 'now', () => ++timestamp);
  for (let i = 1; i <= 7; i++) addTask($, 'Задача ' + i);
  window.schedSetDay(window.shiftDay(today, 1));
  window.navTo('home');
  window.navTo('schedule');
  assert.equal($('.day-current-name').textContent, 'завтра');
  window.navTo('home');
  $('.jy-more').click();
  assert.equal($('.day-current-name').textContent, 'сегодня');
  assert.equal(window.document.querySelectorAll('#ms-schedule .task-card').length, 7);
});

test('Настройки и экспорт доступны в браузере без Notification', t => {
  const { $, window } = openApp(t);
  delete window.Notification;
  window.navTo('settings');
  assert.ok($('#ms-settings [onclick="exportData()"]'));
  assert.match($('#ms-settings').textContent, /не поддерживаются/i);
  assert.equal($('#ms-settings [onclick="requestNotifPermission()"]'), null);
});

test('Без Notification нажатие на напоминание объясняет ограничение', t => {
  const { $, window } = openApp(t);
  delete window.Notification;
  window.navTo('schedule');
  addTask($, 'Встреча', '16:00');
  $('.notif-btn').click();
  assert.match($('#toast').textContent, /не поддерживаются/i);
  assert.equal($('#overlay.open'), null);
});

test('Название с апострофом и кавычками сохраняется в окне напоминания', t => {
  const { $, window, data } = openApp(t);
  window.Notification = { permission: 'granted' };
  const title = 'O\'Reilly & "HTML <div>"';
  window.navTo('schedule');
  addTask($, title, '16:00');
  $('.notif-btn').click();
  assert.ok($('#overlay.open #panel').textContent.includes(title));
  $('.reminder-opt').click();
  assert.deepEqual(Object.values(data().reminders), [5]);
  $('.notif-btn').click();
  $('.reminder-opt-off').click();
  assert.deepEqual(data().reminders, {});
});

test('При отказе браузера приложение не предлагает снова запрашивать разрешение', t => {
  const { $, window } = openApp(t);
  window.Notification = { permission: 'denied' };
  window.navTo('settings');
  assert.match($('#ms-settings').textContent, /Заблокированы/);
  assert.equal($('#ms-settings [onclick="requestNotifPermission()"]'), null);
});

test('Для первого запроса уведомлений остаётся кнопка включения', t => {
  const { $, window } = openApp(t);
  window.Notification = { permission: 'default' };
  window.navTo('settings');
  assert.ok($('#ms-settings [onclick="requestNotifPermission()"]'));
});
