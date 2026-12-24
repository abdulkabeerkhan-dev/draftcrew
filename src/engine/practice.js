'use strict';
// A rehearsal with no AI in it. Every answer below is written in advance for the sample files,
// but the file reading, the sums, the Office windows and the finished file are all real.
const { compact } = require('./looks');
const wait = (ms, s) => new Promise((ok, no) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(t); no(new Error('stopped')); }, { once: true }); });

const PLANS = {
  deck: { title: 'Corner Cup: investor pitch', kind: 'deck', file_name: 'Corner Cup pitch deck', look: 'peacock',
    must_have: ['The problem we solve', 'What we do', 'Growth, with a chart', 'What customers say', 'The money we want to raise', 'The team'],
    outline: ['Cover', 'The problem', 'What we do', 'Growth in numbers', 'Revenue by month chart', 'What customers say', 'Four new shops in 2027', 'Where the money goes', 'The team', 'Closing'], numbers: 'Revenue and profit by year, revenue by month' },
  annual: { title: 'Corner Cup annual report 2026', kind: 'report', file_name: 'Corner Cup annual report 2026', look: 'peacock',
    must_have: ['Total revenue and profit', 'Growth against last year', 'Results by shop', 'Results by category', 'Month by month trend'],
    outline: ['The year in numbers', 'Month by month', 'Shop by shop', 'What people bought', 'What this means for 2027'], numbers: 'Revenue, cost and profit by year, shop, category and month' },
  report: { title: 'Corner Cup: where we stand', kind: 'report', file_name: 'Corner Cup business report', look: 'cobalt',
    must_have: ['A summary of the business', 'Sales results', 'What customers think', 'Plans and risks'],
    outline: ['The short version', 'How sales are doing', 'What customers think', 'Plans for 2027', 'Risks to watch'], numbers: 'Revenue and profit by year and shop' },
  sheet: { title: 'Corner Cup sales summary', kind: 'sheet', file_name: 'Corner Cup sales summary', look: 'peacock',
    must_have: ['Sales by month', 'Sales by shop', 'Sales by category'], outline: ['By month', 'By shop', 'By category'], numbers: 'Revenue, cost and profit by month, shop and category' },
};

const F = 'corner-cup-sales.xlsx';
const M = [{ column: 'Revenue USD', do: 'sum', name: 'Revenue' }, { column: 'Cost USD', do: 'sum', name: 'Cost' }, { column: 'Revenue USD - Cost USD', do: 'sum', name: 'Profit' }];
const in2026 = [{ column: 'Month', is: 'equals', value: '2026' }];
const SUMS = [
  { title: 'Results by year', file: F, sheet: 'Sales', group_by: 'Month', date_unit: 'year', measures: M },
  { title: 'Revenue by month, 2026', file: F, sheet: 'Sales', group_by: 'Month', date_unit: 'month', measures: M, where: in2026 },
  { title: 'Results by shop, 2026', file: F, sheet: 'Sales', group_by: 'Shop', measures: M, where: in2026, share: true },
  { title: 'Results by category, 2026', file: F, sheet: 'Sales', group_by: 'Category', measures: M, where: in2026, share: true },
];

/** Reads our own table text back into rows. */
function tables(text) {
  const out = {};
  for (const m of text.matchAll(/^(T\d+) "([^"]+)"\n([^\n]+)\n((?:[^\n]+ \| [^\n]+\n?)+)/gm)) out[m[1]] = m[4].trim().split('\n').map((l) => l.split(' | ').map((c) => (c !== '' && !Number.isNaN(Number(c)) ? Number(c) : c)));
  return out;
}

function made(plan, text) {
  const T = tables(text);
  const [y25, y26] = T.T1 || [[0, 0, 0, 0], [0, 0, 0, 0]];
  const fact = (n) => Number((new RegExp(`^${n} = (-?[\\d.]+)`, 'm').exec(text) || [])[1] || 0);
  const grow = `${fact('Revenue growth %').toFixed(1)}%`, margin = `${fact('Profit margin 2026 %').toFixed(1)}%`;
  const br = T.T3 || [['', 0, 0, 0, 0]], cat = T.T4 || [['', 0, 0, 0, 0]], mon = [...(T.T2 || [['', 0]])].sort((a, b) => b[1] - a[1]);
  const rs = (n) => `$${compact(n)}`;
  if (plan === PLANS.sheet) return [{ name: 'By month', table: 'T2', total: true }, { name: 'By shop', table: 'T3', total: true }, { name: 'By category', table: 'T4', total: true }];
  if (plan === PLANS.deck) return [
    { layout: 'cover', title: 'Everyday coffee, done properly', text: 'Corner Cup investor pitch', points: [{ text: 'Raising $2 million for 4 new shops in 2027' }], notes: 'Thank you for your time. I want to show you what we built and where it goes next.' },
    { layout: 'compare', title: 'Families have nowhere good to sit', points: [{ head: 'Coffee carts', text: 'Cheap and quick, but there is nowhere to sit.' }, { head: 'Big chains', text: 'Comfortable, but they charge about 40% more.' }, { head: 'The gap', text: 'A clean, friendly place at everyday prices. That is where we sit.' }], notes: 'Ask who took their family out for coffee last month.' },
    { layout: 'points', title: 'We make coffee people come back for', points: [{ head: 'Fresh', text: 'Every cup is made to order in under 4 minutes.' }, { head: 'Fair', text: 'Coffee, pastries and all-day breakfast at everyday prices.' }, { head: 'Same taste', text: 'One central kitchen in Chicago supplies every shop.' }, { head: 'For families', text: 'Bright rooms built for families and students.' }], notes: 'The central kitchen is what lets us grow without losing the taste.' },
    { layout: 'stats', title: `Revenue grew ${grow} in one year`, stats: [{ value: rs(y26[1]), label: 'revenue in 2026' }, { value: grow, label: 'growth on 2025' }, { value: margin, label: 'left after direct costs' }, { value: '5', label: 'shops open' }], text: `We made ${rs(y26[3])} after direct costs in 2026, up from ${rs(y25[3])} in 2025.`, notes: 'These come straight from our sales sheet.' },
    { layout: 'chart', title: `${mon[0][0].split(' ')[0]} was our best month of 2026`, table: 'T2', chart: 'bar', columns: ['Revenue'], text: `${mon[0][0]} brought in ${rs(mon[0][1])}.\nCold months sell more coffee, so we plan openings around winter.`, notes: 'Point out the winter peaks.' },
    { layout: 'stats', title: 'Customers love it, and tell friends', stats: [{ value: '86%', label: 'would recommend us to a friend' }, { value: '71%', label: 'visit at least once a week' }, { value: '64%', label: 'come with family' }], text: '"Same taste in Boston and Denver. That is rare." Customer, Boston', notes: 'We asked 1,240 customers in October 2026.' },
    { layout: 'timeline', title: 'Four new cities in 2027', points: [{ head: 'March', text: 'Seattle opens' }, { head: 'June', text: 'Nashville opens' }, { head: 'August', text: 'Minneapolis opens' }, { head: 'November', text: 'Philadelphia opens' }], notes: 'Each opening follows the same playbook.' },
    { layout: 'points', title: 'We want to raise $2 million', points: [{ head: '$1.3M', text: 'Fitting out the 4 shops' }, { head: '$400K', text: 'A second central kitchen in Boston' }, { head: '$200K', text: 'A delivery app and drivers, the top request from customers' }, { head: '$100K', text: 'Kept aside for surprises' }], notes: 'Delivery was the top request, chosen by 38% of customers.' },
    { layout: 'compare', title: 'A team that has done this before', points: [{ head: 'Maya Collins', text: 'Co-founder. Ran operations for a restaurant group for 9 years.' }, { head: 'Ben Carter', text: 'Co-founder. Looks after finance and new sites.' }, { head: 'Grace Miller', text: 'Leads our central kitchen.' }], notes: 'Introduce each person.' },
    { layout: 'closing', title: 'Come have a cup with us', text: '$2 million. Four new cities. The same coffee.', notes: 'Invite them to the Chicago shop.' },
  ];
  if (plan === PLANS.annual) return [
    { heading: 'The year in numbers', stats: [{ value: rs(y26[1]), label: 'revenue' }, { value: rs(y26[3]), label: 'profit after direct costs' }, { value: grow, label: 'revenue growth' }], paragraphs: [`Corner Cup brought in ${rs(y26[1])} in 2026, against ${rs(y25[1])} in 2025. That is growth of ${grow}.`, `After direct costs, ${margin} of revenue was left. Rent, salaries and tax are not in the sheet, so they are not taken off here.`], table: 'T1' },
    { heading: 'Month by month', paragraphs: [`${mon[0][0]} was the strongest month, with ${rs(mon[0][1])}. ${mon[mon.length - 1][0]} was the quietest, with ${rs(mon[mon.length - 1][1])}. Sales dip in the summer heat and climb again as winter comes.`], chart_table: 'T2', chart: 'line', columns: ['Revenue', 'Profit'], caption: 'Revenue and profit by month in 2026, USD' },
    { heading: 'Shop by shop', paragraphs: [`${br[0][0]} led with ${rs(br[0][1])}, which is ${br[0][4]}% of all revenue. ${br[1][0]} came next with ${rs(br[1][1])}.`], chart_table: 'T3', chart: 'bar', columns: ['Revenue'], caption: 'Revenue by shop in 2026, USD', table: 'T3' },
    { heading: 'What people bought', paragraphs: [`${cat[0][0]} made up ${cat[0][4]}% of revenue. ${cat[1][0]} followed with ${cat[1][4]}%.`], chart_table: 'T4', chart: 'pie', caption: 'Share of 2026 revenue by category', callout: `${cat[0][0]} brings people in. Food makes the bill bigger.` },
    { heading: 'What this means for 2027', bullets: ['Plan new openings for the cold months, when sales are strongest.', `Learn from ${br[0][0]}, our biggest shop, and copy what works.`, 'Add rent, salaries and tax to this sheet, so next year\'s report can show net profit.'] },
  ];
  return [
    { heading: 'The short version', stats: [{ value: rs(y26[1]), label: 'revenue in 2026' }, { value: grow, label: 'growth on 2025' }, { value: '86%', label: 'would recommend us' }], paragraphs: ['Corner Cup is growing, customers like it, and the founders want to open 4 more shops in 2027. Delivery is the clearest gap.'] },
    { heading: 'How sales are doing', paragraphs: [`Revenue reached ${rs(y26[1])} in 2026, up ${grow} from ${rs(y25[1])}. ${br[0][0]} is the biggest shop, with ${br[0][4]}% of sales.`], chart_table: 'T3', chart: 'bar', columns: ['Revenue'], caption: 'Revenue by shop in 2026, USD' },
    { heading: 'What customers think', paragraphs: ['The October 2026 survey reached 1,240 customers across all 5 shops.'], bullets: ['71% visit at least once a week.', '64% come with family.', '38% want home delivery, the top request.', '22% complain about waiting for a table on weekends.'], callout: '"My kids ask for the cinnamon roll every Sunday." Customer, Chicago' },
    { heading: 'Plans for 2027', paragraphs: ['The founders want to raise $2 million. $1.3 million goes to fitting out 4 shops, $400,000 to a second kitchen in Boston, and $200,000 to delivery. $100,000 stays in reserve.'], bullets: ['Seattle in March', 'Nashville in June', 'Minneapolis in August', 'Philadelphia in November'] },
    { heading: 'Risks to watch', bullets: ['Milk prices rose 14% in 2026. The team now buys on 6-month contracts.', 'Trained staff are hard to find. A training kitchen starts in Chicago in January 2027.'] },
  ];
}

function practice({ pace = 1 } = {}) {
  let plan, crunched = 0, n = 0;
  const reply = (name, args) => ({ text: '', calls: [{ id: `p${++n}`, name, args }], raw: null, usage: { in: 0, out: 0 } });
  return { small: false, rehearsal: true, label: 'Practice', async chat({ messages, tools, signal }) {
    await wait(1100 * pace, signal);
    const ask = messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n');
    const name = tools?.[0]?.name;
    if (name === 'make_plan') {
      const j = /The job: ([^\n]*)/.exec(ask)[1];
      plan = PLANS[/pitch|deck|slide|present/i.test(j) ? 'deck' : /annual/i.test(j) ? 'annual' : /excel (file|summary|workbook)|spreadsheet|workbook/i.test(j) && !/report/i.test(j) ? 'sheet' : 'report'];
      crunched = 0;
      return reply('make_plan', plan);
    }
    if (name === 'sum_table') {
      if (crunched < SUMS.length) return reply('sum_table', SUMS[crunched++]);
      if (crunched++ === SUMS.length) {
        const [a, b] = tables(messages.flatMap((m) => m.results || []).map((r) => r.text + '\n').join('\n')).T1;
        return reply('calculate', { sums: [{ name: 'Revenue growth %', sum: `(${b[1]} - ${a[1]}) / ${a[1]} * 100` }, { name: 'Profit margin 2026 %', sum: `${b[3]} / ${b[1]} * 100` }] });
      }
      return { text: 'DONE', calls: [], raw: null, usage: { in: 0, out: 0 } };
    }
    if (name === 'give_review') return reply(name, /^The change:/.test(ask) ? { must_have: [], fixes: [{ number: 1, action: 'rewrite', what: 'Practice runs can only show how a change works' }], summary: 'This was a practice change. Add your key to make real ones.' } : { must_have: plan.must_have.map((_, i) => ({ item: i + 1, done: true })), fixes: [], summary: `I made ${plan.title}. ${plan.kind === 'sheet' ? 'Each sheet has a total row.' : 'Revenue grew strongly in 2026, and Chicago leads the shops.'}` });
    if (/^add_/.test(name || '')) {
      const all = made(plan, ask), r = /Now make only numbers? (\d+)(?: to (\d+))?/.exec(ask);
      const key = { add_slides: 'slides', add_sections: 'sections', add_sheets: 'sheets' }[name];
      return reply(name, { [key]: r ? all.slice(r[1] - 1, r[2] || r[1]) : [all[0]] });
    }
    return { text: '- Notes taken from the file for this practice run.', calls: [], raw: null, usage: { in: 0, out: 0 } };
  } };
}

module.exports = { practice };
