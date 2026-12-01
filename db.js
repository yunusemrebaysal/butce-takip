/* ============================================================
   DB.JS — LocalStorage Data Layer
   ============================================================ */

const DB_KEY = 'butce_v1';

function getDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return makeDefaultDB();
    const parsed = JSON.parse(raw);
    return {
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      incomeSources: Array.isArray(parsed.incomeSources) ? parsed.incomeSources : [],
      offDays: Array.isArray(parsed.offDays) ? parsed.offDays : [],
      monthAdjustments: parsed.monthAdjustments && typeof parsed.monthAdjustments === 'object' ? parsed.monthAdjustments : {},
    };
  } catch { return makeDefaultDB(); }
}

function makeDefaultDB() {
  return {
    transactions: [],
    categories: [],
    incomeSources: [],
    offDays: [],
    monthAdjustments: {},
  };
}

function saveDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---- TRANSACTIONS ---- */
function getTransactions() {
  return getDB().transactions;
}

function getTransactionsByMonth(year, month) {
  return getTransactions().filter(tx => {
    const d = new Date(tx.date + 'T00:00:00');
    return d.getFullYear() === year && d.getMonth() + 1 === month;
  });
}

function addTransaction(tx) {
  const db = getDB();
  tx.id = newId();
  tx.createdAt = new Date().toISOString();
  db.transactions.unshift(tx);
  saveDB(db);
  return tx;
}

function deleteTransaction(id) {
  const db = getDB();
  db.transactions = db.transactions.filter(t => t.id !== id);
  saveDB(db);
}

/* ---- CATEGORIES ---- */
function getCategories() {
  return getDB().categories;
}

function addCategory(cat) {
  const db = getDB();
  cat.id = newId();
  db.categories.push(cat);
  saveDB(db);
  return cat;
}

function updateCategory(id, data) {
  const db = getDB();
  const i = db.categories.findIndex(c => c.id === id);
  if (i !== -1) db.categories[i] = { ...db.categories[i], ...data };
  saveDB(db);
}

function deleteCategory(id) {
  const db = getDB();
  db.categories = db.categories.filter(c => c.id !== id);
  saveDB(db);
}

/* ---- INCOME SOURCES ---- */
function getIncomeSources() {
  return getDB().incomeSources;
}

function addIncomeSource(src) {
  const db = getDB();
  src.id = newId();
  db.incomeSources.push(src);
  saveDB(db);
  return src;
}

function updateIncomeSource(id, data) {
  const db = getDB();
  const i = db.incomeSources.findIndex(s => s.id === id);
  if (i !== -1) db.incomeSources[i] = { ...db.incomeSources[i], ...data };
  saveDB(db);
}

function deleteIncomeSource(id) {
  const db = getDB();
  db.incomeSources = db.incomeSources.filter(s => s.id !== id);
  saveDB(db);
}

/* ---- OFF DAYS & WEEKDAY ADJUSTMENTS ---- */
function monthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function toDateStr(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDateParts(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return { y, m, d };
}

function getOffDays() {
  return getDB().offDays;
}

function addOffDay(entry) {
  const db = getDB();
  let start = entry.startDate;
  let end = entry.endDate || entry.startDate;
  if (end < start) [start, end] = [end, start];
  const item = {
    id: newId(),
    startDate: start,
    endDate: end,
    reason: (entry.reason || '').trim() || 'İzin / Tatil',
    createdAt: new Date().toISOString(),
  };
  db.offDays.push(item);
  db.offDays.sort((a, b) => a.startDate.localeCompare(b.startDate));
  saveDB(db);
  return item;
}

function deleteOffDay(id) {
  const db = getDB();
  db.offDays = db.offDays.filter(o => o.id !== id);
  saveDB(db);
}

function getMonthAdjustment(year, month) {
  const db = getDB();
  return Number(db.monthAdjustments[monthKey(year, month)] || 0);
}

function setMonthAdjustment(year, month, value) {
  const db = getDB();
  const key = monthKey(year, month);
  if (!value) delete db.monthAdjustments[key];
  else db.monthAdjustments[key] = value;
  saveDB(db);
}

function countWeekdaysInRange(startDate, endDate, filterYear = null, filterMonth = null) {
  if (!startDate) return 0;
  let s = startDate;
  let e = endDate || startDate;
  if (e < s) [s, e] = [e, s];

  const sp = parseDateParts(s);
  const ep = parseDateParts(e);
  if (!sp.y || !sp.m || !sp.d || !ep.y || !ep.m || !ep.d) return 0;

  let cur = new Date(sp.y, sp.m - 1, sp.d);
  const last = new Date(ep.y, ep.m - 1, ep.d);
  let count = 0;

  while (cur <= last) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) {
      if (!filterYear || (cur.getFullYear() === filterYear && cur.getMonth() + 1 === filterMonth)) {
        count++;
      }
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

/* ---- CALCULATIONS ---- */

/**
 * Returns raw calendar weekdays (Mon–Fri) in a given month.
 */
function getBaseWeekdaysInMonth(year, month) {
  let count = 0;
  const days = new Date(year, month, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

/**
 * Detailed weekday calculation accounting for leave/holiday dates and manual ± adjustment.
 */
function getWeekdaysDetails(year, month) {
  const baseWeekdays = getBaseWeekdaysInMonth(year, month);
  const offDays = getOffDays();
  const days = new Date(year, month, 0).getDate();
  const monthStart = toDateStr(year, month, 1);
  const monthEnd = toDateStr(year, month, days);

  const offWeekdayDates = new Set();
  for (let d = 1; d <= days; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    if (dow === 0 || dow === 6) continue;
    const ds = toDateStr(year, month, d);
    if (offDays.some(o => ds >= o.startDate && ds <= o.endDate)) {
      offWeekdayDates.add(ds);
    }
  }

  const monthOffDays = offDays
    .filter(o => o.endDate >= monthStart && o.startDate <= monthEnd)
    .map(o => ({
      ...o,
      deductedWeekdays: countWeekdaysInRange(o.startDate, o.endDate, year, month),
    }));

  const offWeekdaysCount = offWeekdayDates.size;
  const manualAdjustment = getMonthAdjustment(year, month);
  const effectiveWeekdays = Math.max(0, baseWeekdays - offWeekdaysCount + manualAdjustment);

  return {
    baseWeekdays,
    offWeekdaysCount,
    manualAdjustment,
    effectiveWeekdays,
    monthOffDays,
  };
}

/**
 * Returns effective active weekdays for a given month.
 */
function getWeekdaysInMonth(year, month) {
  return getWeekdaysDetails(year, month).effectiveWeekdays;
}

/**
 * Calculates estimated monthly budget based on:
 * - hafta_ici categories: amount/day × effective weekdays in month
 * - sabit categories: fixed monthly amount
 */
function calcMonthlyEstimate(year, month) {
  const weekdayDetails = getWeekdaysDetails(year, month);
  const weekdays = weekdayDetails.effectiveWeekdays;
  const categories = getCategories();
  let total = 0;
  const breakdown = categories.map(cat => {
    const monthly = cat.type === 'hafta_ici'
      ? (cat.amount || 0) * weekdays
      : (cat.amount || 0);
    total += monthly;
    return { ...cat, monthlyAmount: monthly };
  });
  return { total, weekdays, weekdayDetails, breakdown };
}

/**
 * Full month statistics combining actual transactions + estimates
 */
function calcMonthStats(year, month) {
  const txs = getTransactionsByMonth(year, month);
  const totalGelir = txs.filter(t => t.type === 'gelir').reduce((s, t) => s + t.amount, 0);
  const totalGider = txs.filter(t => t.type === 'gider').reduce((s, t) => s + t.amount, 0);
  const { total: estimated, weekdays, weekdayDetails, breakdown } = calcMonthlyEstimate(year, month);
  return { txs, totalGelir, totalGider, net: totalGelir - totalGider, estimated, weekdays, weekdayDetails, breakdown };
}
