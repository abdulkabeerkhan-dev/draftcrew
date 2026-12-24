'use strict';
// Three looks. Every font here ships with Windows or Office.
const LOOKS = {
  peacock: { name: 'Peacock', dark: '0B3B3C', page: 'FFFFFF', ink: '14292A', soft: '5C7071', line: 'D5DEDC', wash: 'EDF3F1', main: '0E6B6B', pop: 'F2A71B', onDark: 'FFFFFF', head: 'Georgia', body: 'Calibri', series: ['0E6B6B', 'F2A71B', 'D9482B', '6FA8A0', '8A5A83', 'B9C36B'] },
  vermilion: { name: 'Vermilion', dark: 'C8321E', page: 'FFFFFF', ink: '1D1A1A', soft: '6D6562', line: 'E2DAD7', wash: 'F7F0EE', main: 'C8321E', pop: '1F2A44', onDark: 'FFFFFF', head: 'Arial', body: 'Arial', series: ['C8321E', '1F2A44', 'E79A3C', '7C8DA6', '8C5B4B', 'BFB1A8'] },
  cobalt: { name: 'Cobalt', dark: '1B3FA8', page: 'FFFFFF', ink: '161B2C', soft: '5D6479', line: 'D9DDE8', wash: 'EFF2FA', main: '1B3FA8', pop: 'F25C7A', onDark: 'FFFFFF', head: 'Segoe UI', body: 'Segoe UI', series: ['1B3FA8', 'F25C7A', '3BA7A0', 'F0B544', '7B6FD0', '9AA3B8'] },
};
const look = (n) => LOOKS[String(n || '').toLowerCase()] || LOOKS.peacock;

const compact = (n) => {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  const a = Math.abs(n);
  const f = (v, s) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en-US') : String(Math.round(v * 10) / 10)) + s;
  if (a >= 1e9) return f(n / 1e9, 'B');
  if (a >= 1e6) return f(n / 1e6, 'M');
  if (a >= 1e4) return f(n / 1e3, 'K');
  return Math.round(n * 100) / 100 === Math.round(n) ? Math.round(n).toLocaleString('en-US') : (Math.round(n * 100) / 100).toLocaleString('en-US');
};
const full = (v) => (typeof v === 'number' ? (Math.round(v * 100) / 100).toLocaleString('en-US') : v === null || v === undefined ? '' : String(v));

module.exports = { LOOKS, look, compact, full };
