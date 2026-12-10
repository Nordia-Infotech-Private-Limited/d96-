import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const scripts = html => [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map(match => match[1]).filter(body => body.trim());
const questions = read('questions.js');
const result = scripts(read('result.html')).find(body => body.includes('Loss visibility score'));
assert.ok(result, 'result page scoring script is present');

function render(answers) {
  const elements = new Map();
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, { innerHTML: '', hidden: false, addEventListener() {} });
      return elements.get(id);
    }
  };
  const context = vm.createContext({
    window: {}, document, URLSearchParams, location: { search: '?a=' + encodeURIComponent(answers) },
    fetch() { throw new Error('Network access is forbidden in tests'); }
  });
  new vm.Script(questions).runInContext(context);
  new vm.Script(result).runInContext(context);
  return { elements, topics: context.window.NORDIA_TOPICS, options: context.window.NORDIA_OPTS };
}

test('all HTML inline scripts compile without running network calls', () => {
  for (const page of ['index.html', 'check.html', 'result.html']) {
    for (const body of scripts(read(page))) new vm.Script(body, { filename: page });
  }
  for (const file of ['config.js', 'questions.js', 'apps-script.gs']) new vm.Script(read(file), { filename: file });
});
test('ten questions and three answer options have stable IDs', () => {
  const {topics, options} = render('AAAAAAAAAA');
  assert.equal(topics.flatMap(t => t[1]).map(q => q[0]).join(','), '1,2,3,4,5,6,7,8,9,10');
  assert.equal(options.map(o => o[0]).join(','), 'A,B,C');
});
for (const [answers, expected] of [['AAAAAAAAAA',100], ['BBBBBBBBBB',50], ['CCCCCCCCCC',0], ['AAAABBBBCC',60]]) {
  test('score calculation ' + expected, () => {
    const {elements} = render(answers);
    assert.match(elements.get('result').innerHTML, new RegExp('score ' + expected + ' out of 100'));
  });
}
test('invalid answers cannot show a submission form', () => {
  const {elements} = render('bad');
  assert.match(elements.get('result').innerHTML, /No answers found/);
  assert.equal(elements.get('formCard').hidden, true);
});
test('kiosk pages: inline scripts compile', () => {
  for (const page of ['kiosk/index.html', 'kiosk/admin.html']) {
    for (const body of scripts(read(page))) new vm.Script(body, { filename: page });
  }
});
test('kiosk service worker and manifest parse', () => {
  new vm.Script(read('kiosk/sw.js'), { filename: 'kiosk/sw.js' });
  const m = JSON.parse(read('kiosk/manifest.webmanifest'));
  assert.ok(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512'));
  for (const f of m.icons.map(i => 'kiosk/' + i.src)) assert.ok(fs.existsSync(new URL('../' + f, import.meta.url)), f);
});
