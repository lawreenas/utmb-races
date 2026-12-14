#!/usr/bin/env node
// Validate the curated race lists: data/europe-races.json (Iconic Europe) and data/usa-races.json (Iconic USA).
// Usage: node validate.mjs [repo-root]
// Exits 1 on errors. Warnings (stale or past data, possible UTMB overlap) don't fail the run.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execSync } from 'node:child_process';

const root = process.argv[2] || execSync('git rev-parse --show-toplevel').toString().trim();
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const geo = {};
vm.runInNewContext(`${read('geo.js')}; out.continentOf = continentOf;`, { out: geo });

const LISTS = [
  { file: 'data/europe-races.json', continent: 'Europe', country: null },
  { file: 'data/usa-races.json', continent: 'North America', country: 'United States' },
];
const utmbEvents = JSON.parse(read('data/races.json')).races.map((r) => String(r.name).split(' - ')[0]);

const STATUSES = ['registration_open', 'available_soon', 'lottery', 'registration_sold_out', 'registration_closed', 'unknown'];
const ENTRIES = ['first-come', 'lottery', 'qualification', 'invitation', 'mixed'];
const TERRAIN = ['mountain', 'highAltitude', 'glacier', 'singleTrack', 'hikingTrail', 'woods', 'hill', 'coastalPath', 'beach', 'road', 'nightTime', 'dayTime', 'jungle'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const STALE_DAYS = 60;

const errors = [];
const warnings = [];
let total = 0;
const ids = new Set(); // across both lists: likes are stored by id
const today = new Date(); today.setHours(0, 0, 0, 0);
const daysAgo = (iso) => Math.floor((today - new Date(`${iso}T00:00`)) / 864e5);
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/by utmb.*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();

for (const list of LISTS) {
  let data;
  try { data = JSON.parse(read(list.file)); } catch (e) { errors.push(`${list.file}: ${e.message}`); continue; }
  total += (data.races || []).length;

  if (!Array.isArray(data.races)) errors.push(`${list.file}: "races" must be an array`);
  if (!data.updatedAt || !ISO.test(String(data.updatedAt).slice(0, 10))) errors.push(`${list.file}: "updatedAt" must be an ISO date`);

  for (const [i, r] of (data.races || []).entries()) {
    const at = `${list.file} races[${i}] ${r.id || '(no id)'}`;
    const err = (m) => errors.push(`${at}: ${m}`);
    const warn = (m) => warnings.push(`${at}: ${m}`);

    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id || '')) err('id must be a kebab-case slug');
    if (ids.has(r.id)) err('duplicate id (ids must be unique across both lists)');
    ids.add(r.id);

    if (!r.event) err('event is required');
    if (r.startDate != null && !ISO.test(r.startDate)) err('startDate must be YYYY-MM-DD or null');
    if (r.startDate == null && !r.dateNote) err('dateNote is required when startDate is null');
    if (r.startDate && new Date(`${r.startDate}T00:00`) < today) warn(`startDate ${r.startDate} is in the past — roll over to the next edition`);

    const parts = String(r.startLocation || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) err('startLocation must be "Place, Country"');
    else if (geo.continentOf(parts.at(-1)) !== list.continent) err(`country "${parts.at(-1)}" isn't mapped to ${list.continent} in geo.js`);
    else if (list.country && parts.at(-1) !== list.country) err(`country must be "${list.country}"`);
    else if (list.country === 'United States' && parts.length < 3) err('startLocation must be "Town, State, United States"');

    for (const k of ['distance', 'elevationGain']) {
      if (r[k] != null && (typeof r[k] !== 'number' || r[k] < 0)) err(`${k} must be a non-negative number or null`);
    }
    if (r.distance == null) warn('distance is missing');

    if (!STATUSES.includes(r.status)) err(`status must be one of ${STATUSES.join(', ')}`);
    if (r.entry != null && !ENTRIES.includes(r.entry)) err(`entry must be one of ${ENTRIES.join(', ')}`);
    if (!/^https:\/\//.test(r.link || '')) err('link must be an https URL');
    (r.terrain || []).forEach((t) => { if (!TERRAIN.includes(t)) err(`unknown terrain "${t}"`); });

    if (!ISO.test(r.lastChecked || '')) err('lastChecked must be YYYY-MM-DD');
    else if (daysAgo(r.lastChecked) > STALE_DAYS) warn(`lastChecked ${r.lastChecked} is older than ${STALE_DAYS} days`);
    if (!Array.isArray(r.sources) || !r.sources.length) warn('no sources listed');

    for (const k of ['registrationOpens', 'registrationCloses']) {
      if (r[k] != null && !ISO.test(r[k])) err(`${k} must be YYYY-MM-DD or null`);
    }
    if (r.registrationOpens && r.registrationCloses && r.registrationOpens > r.registrationCloses) err('registrationOpens is after registrationCloses');
    if (!r.registrationOpens && !r.registrationCloses && !r.registrationNote) warn('no registration dates or registrationNote');
    if (!Array.isArray(r.checkUrls) || !r.checkUrls.length) warn('no checkUrls — say where to re-check status next time');
    else r.checkUrls.forEach((u) => { if (!/^https:\/\//.test(u)) err(`checkUrls entry is not an https URL: ${u}`); });
    if (!r.checkNotes) warn('no checkNotes');

    const ev = norm(r.event || '');
    const hit = utmbEvents.find((u) => { const n = norm(u); return n && ev && (n.includes(ev) || ev.includes(n)); });
    if (hit) warn(`looks like UTMB World Series event "${hit}" — it doesn't belong on this list`);
  }

}

warnings.forEach((w) => console.log(`warn   ${w}`));
errors.forEach((e) => console.log(`error  ${e}`));
console.log(`\n${total} races · ${errors.length} errors · ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
