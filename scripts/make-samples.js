'use strict';
// Makes the sample files. Corner Cup is an invented company, and so are all its numbers.
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'samples');
const D = require('docx');
const write = require('write-excel-file/node').default;

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const places = [['Chicago', 1.35], ['Boston', 1.2], ['Denver', 0.95], ['Austin', 0.6], ['Portland', 0.5]];
const cats = [['Coffee', 4.6, 0.31, 1], ['Pastries', 4.9, 0.44, 0.52], ['Breakfast', 9.5, 0.5, 0.3]];

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const rows = [];
  for (const y of [2025, 2026]) for (let m = 0; m < 12; m++) for (const [b, k] of places) for (const [c, price, cost, share] of cats) {
    if (b === 'Portland' && y === 2025 && m < 5) continue; // opened June 2025
    const season = 1 + 0.22 * Math.cos((m / 12) * Math.PI * 2);
    const orders = Math.round(5200 * k * share * season * (y === 2026 ? 1.17 + m * 0.012 : 1) * (0.93 + rnd() * 0.14));
    const revenue = Math.round((orders * price * (0.97 + rnd() * 0.06)) / 10) * 10;
    rows.push([new Date(Date.UTC(y, m, 1)), b, c, orders, revenue, Math.round((revenue * (cost + (rnd() - 0.5) * 0.03)) / 10) * 10]);
  }
  const head = (h) => h.map((v) => ({ value: v, fontWeight: 'bold' }));
  await write([
    { sheet: 'Sales', data: [head(['Month', 'Shop', 'Category', 'Orders', 'Revenue USD', 'Cost USD']), ...rows.map((r) => r.map((v) => (v instanceof Date ? { value: v, type: Date, format: 'mmm yyyy' } : { value: v })))], stickyRowsCount: 1, columns: [12, 14, 12, 10, 14, 14].map((width) => ({ width })) },
    { sheet: 'Team', data: [head(['Shop', 'Opened', 'Staff', 'Seats']), ...[['Chicago', 2021, 34, 90], ['Boston', 2022, 31, 84], ['Denver', 2023, 24, 66], ['Austin', 2024, 17, 52], ['Portland', 2025, 15, 48]].map((r) => r.map((value) => ({ value })))] },
  ]).toFile(path.join(out, 'corner-cup-sales.xlsx'));

  const P = (t, heading) => new D.Paragraph({ text: t, heading });
  fs.writeFileSync(path.join(out, 'company-profile.docx'), await D.Packer.toBuffer(new D.Document({ sections: [{ children: [
    P('Corner Cup: company profile', D.HeadingLevel.HEADING_1),
    P('Corner Cup is a chain of coffee shops. Maya Collins and Ben Carter opened the first one in Chicago in 2021. Today we run 5 shops in Chicago, Boston, Denver, Austin and Portland.'),
    P('The problem', D.HeadingLevel.HEADING_2),
    P('Good coffee is easy to find, but friendly places to sit with family are not. Coffee carts are cheap but have no seats. Big chains are comfortable but charge about 40% more.'),
    P('What we do', D.HeadingLevel.HEADING_2),
    P('We serve fresh coffee, pastries and all-day breakfast at everyday prices, in bright rooms built for families and students. Every cup is made to order in under 4 minutes. One central kitchen in Chicago prepares pastries and dough for every shop, so the taste stays the same.'),
    P('The team', D.HeadingLevel.HEADING_2),
    P('Maya Collins, co-founder, ran operations for a restaurant group for 9 years. Ben Carter, co-founder, looks after finance and new sites. Grace Miller leads our central kitchen.'),
  ] }] })));

  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'samples-'));
  fs.writeFileSync(path.join(tmp, 'customer-survey.docx'), await D.Packer.toBuffer(new D.Document({ sections: [{ children: [
    P('Customer survey, October 2026', D.HeadingLevel.HEADING_1),
    P('We asked 1,240 customers across all 5 shops.'),
    P('86% said they would recommend Corner Cup to a friend.'), P('71% visit at least once a week.'), P('64% come with family.'),
    P('The top request was home delivery, chosen by 38%. Longer opening hours came second with 27%.'),
    P('The top complaint was waiting for a table on weekends, raised by 22%.'),
    P('"My kids ask for the cinnamon roll every Sunday." Customer, Chicago'), P('"Same taste in Boston and Denver. That is rare." Customer, Boston'),
  ] }] })));
  require('child_process').execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', out, path.join(tmp, 'customer-survey.docx')], { stdio: 'ignore' });

  fs.writeFileSync(path.join(out, 'expansion-plan.md'), `# Expansion plan 2027

We want to raise $2 million to open 4 new shops in 2027.

- Seattle: March 2027
- Nashville: June 2027
- Minneapolis: August 2027
- Philadelphia: November 2027

## Where the money goes
- $1.3 million for fitting out the 4 shops
- $400,000 for a second central kitchen in Boston
- $200,000 for a delivery app and drivers
- $100,000 kept aside for surprises

## Risks
- Milk prices rose 14% in 2026. We now buy on 6-month contracts.
- Finding trained staff. We will start a training kitchen in Chicago in January 2027.
`);
})();
