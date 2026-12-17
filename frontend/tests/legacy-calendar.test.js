/* eslint-disable @typescript-eslint/no-require-imports -- Use the repository's TypeScript loader. */
require('./load-typescript.js');
const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { LegacyCalendar } = require('../src/app/legacy/LegacyCalendar.tsx');

test('legacy calendar renders identical HTML for alternate ICU lunar month names', t => {
  const formatParts = Intl.DateTimeFormat.prototype.formatToParts;
  let month;
  t.mock.method(Intl.DateTimeFormat.prototype, 'formatToParts', function (date) {
    const options = this.resolvedOptions();
    if (options.calendar === 'chinese' && options.month === 'long') {
      return [{ type: 'month', value: month }];
    }
    return formatParts.call(this, date);
  });
  const render = () => renderToStaticMarkup(React.createElement(LegacyCalendar, {
    initialTime: Date.UTC(2026, 11, 17),
  }));
  for (const [canonical, alternate] of [['十一月', '冬月'], ['十二月', '腊月'], ['闰十一月', '闰冬月']]) {
    month = canonical;
    const server = render();
    assert.equal(server.includes(canonical), true);
    month = alternate;
    assert.equal(render() === server, true);
  }
});
