// 17 Dec: bring Accord's Payments in line with the finance team's Excel receipt log. The log is the record of receipt
// numbers. This works out, from the log rows and Accord's payments, the changes to make. It contains no client data;
// the log is read in the browser only.
//  1. renumber: a payment that matches a log row (same residence, amount and date) but carries another number
//  2. move on: a payment that holds a log number but has nothing in common with that row gets the next free number
//  3. correct: a payment that holds a log number and shares part of the row gets the log's residence, amount or date
//  4. add: a log row whose number no payment will hold
// Rows the log does not settle are left alone: a number that appears twice, a residence of 0 or two residences
// joined (3004 3005), and receipts Accord has split across two residences under one number.

const up = (s) => String(s || '').trim().toUpperCase()
const isNo = (s) => /^YSC-\d+$/.test(up(s))
const numOf = (s) => Number(up(s).replace(/\D/g, '')) || 0
const amt = (x) => Math.round(Number(x) || 0)
const day = (x) => String(x || '').slice(0, 10)
const sameRow = (p, x) => Number(p.unit) === x.unit && amt(p.amount) === amt(x.amount) && day(p.date) === x.date
const goodUnit = (u) => u >= 101 && u <= 9999
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/\.0$/, '')
// 17 Dec (later): the other details follow the log too: who paid, mode, reference, instrument date, bank and towards.
// A blank cell in the log never clears Accord's value, and a reference Excel has cut short (515118000000 for the UTR
// 515118392771, or a stray 0.06605) never replaces the full one.
export function detailsFromLog(p, x, modeOf) {
  const set = {}
  if (x.name && norm(x.name) !== norm(p.payer)) set.payer = x.name
  const m = modeOf ? modeOf(x.modeRaw) : x.mode
  if (m && m !== p.mode) set.mode = m
  const ins = String(x.instrument ?? '').trim(), mine = String(p.instrument ?? '').trim().replace(/\.0$/, '')
  const cut = /^\d*\.\d+$/.test(ins) || /e\+/i.test(ins) || (/^\d{9,}0{3}$/.test(ins) && /^\d+$/.test(mine) && mine.length === ins.length && mine.slice(0, 5) === ins.slice(0, 5))
  if (ins && !cut && norm(ins) !== norm(mine)) set.instrument = ins
  if (x.instrumentDate && x.instrumentDate !== day(p.instrumentDate)) set.instrumentDate = x.instrumentDate
  if (x.bank && norm(x.bank) !== norm(p.bank)) set.bank = x.bank
  if (x.towards && norm(x.towards) !== norm(p.towards)) set.towards = x.towards
  return set
}

export function planRecon(rows, payments, byUnit, receiptNext, modeOf) {
  const seen = {}
  rows.forEach((x) => { if (isNo(x.receiptNo)) seen[up(x.receiptNo)] = (seen[up(x.receiptNo)] || 0) + 1 })
  const logRow = {}
  rows.forEach((x) => { if (isNo(x.receiptNo) && seen[up(x.receiptNo)] === 1) logRow[up(x.receiptNo)] = x })
  const pays = payments.filter((p) => p.receiptNo)
  const byNo = {}
  pays.forEach((p) => (byNo[up(p.receiptNo)] ||= []).push(p))
  const agrees = (p) => { const x = logRow[up(p.receiptNo)]; return !!x && sameRow(p, x) }

  // 1. renumber
  const renum = [], leaving = new Set()
  Object.values(logRow).forEach((x) => {
    if ((byNo[up(x.receiptNo)] || []).some((p) => sameRow(p, x))) return
    const twins = pays.filter((p) => up(p.receiptNo) !== up(x.receiptNo) && sameRow(p, x) && !agrees(p) && !leaving.has(p.id))
    if (twins.length === 1) { leaving.add(twins[0].id); renum.push({ kind: 'renumber', p: twins[0], from: up(twins[0].receiptNo), to: up(x.receiptNo), x, set: detailsFromLog(twins[0], x, modeOf) }) }
  })

  // 2 and 3. what holds a log number but differs from it
  const fixes = [], displaced = [], left = []
  Object.values(logRow).forEach((x) => {
    const mine = (byNo[up(x.receiptNo)] || []).filter((p) => !leaving.has(p.id))
    if (!mine.length) return
    const agree = mine.find((p) => sameRow(p, x))
    if (agree) { const set = detailsFromLog(agree, x, modeOf); if (Object.keys(set).length) fixes.push({ kind: 'fix', p: agree, set, x }); return }
    if (mine.length > 1) {   // split across residences: residence and amount stay, the other details follow the log
      mine.forEach((p) => { const set = detailsFromLog(p, x, modeOf); if (x.date && day(p.date) !== x.date) set.date = x.date; if (Object.keys(set).length) fixes.push({ kind: 'fix', p, set, x }) })
      left.push({ x, why: `Accord has ${up(x.receiptNo)} split across ${mine.map((p) => p.unit).join(' and ')}; residence and amount kept` }); return }
    const p = mine[0]
    const uOk = Number(p.unit) === x.unit, aOk = amt(p.amount) === amt(x.amount), dOk = day(p.date) === x.date
    if (!uOk && !aOk && !dOk) { displaced.push({ kind: 'move', p, from: up(p.receiptNo), x }); return }
    const set = {}, why = []
    if (!uOk) { if (goodUnit(x.unit) && byUnit[x.unit]) set.unit = x.unit; else why.push(goodUnit(x.unit) ? `residence ${x.unit} has no booking` : 'no single residence in the log') }
    if (!aOk && x.amount > 0) set.amount = amt(x.amount)
    if (!dOk && x.date) set.date = x.date
    Object.assign(set, detailsFromLog(p, x, modeOf))
    if (Object.keys(set).length) fixes.push({ kind: 'fix', p, set, x })
    if (why.length) left.push({ x, why: why.join('; ') })
  })

  // the next free numbers, for the payments moved on
  const held = new Set(pays.filter((p) => !leaving.has(p.id)).map((p) => up(p.receiptNo)))
  renum.forEach((r) => held.add(r.to))
  displaced.forEach((m) => held.delete(m.from))
  let k = Math.max(0, ...Object.keys(seen).map(numOf), ...[...held].map(numOf), (Number(receiptNext) || 1) - 1) + 1
  displaced.sort((a, b) => day(a.p.date).localeCompare(day(b.p.date)) || numOf(a.from) - numOf(b.from))
  displaced.forEach((m) => { while (held.has('YSC-' + String(k).padStart(3, '0'))) k++; m.to = 'YSC-' + String(k).padStart(3, '0'); held.add(m.to); k++ })
  displaced.forEach((m) => { if (!renum.some((r) => r.to === m.from)) held.delete(m.from) })

  // order the number changes so a number is free before it is given
  const moves = [...displaced, ...renum], done = [], occupied = new Set(pays.map((p) => up(p.receiptNo)))
  let guard = moves.length + 2
  while (moves.length && guard--) {
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i]
      if (!occupied.has(m.to)) { occupied.delete(m.from); occupied.add(m.to); done.push(m); moves.splice(i, 1); i-- }
    }
  }
  if (moves.length) {   // a ring of swaps: park the first on a spare number, then finish
    const m = moves[0], spare = 'YSC-' + (k + 900)
    done.push({ ...m, to: spare, park: true }); occupied.delete(m.from); occupied.add(spare)
    moves[0] = { ...m, from: spare }
    for (let i = 0; i < moves.length; i++) { const n = moves[i]; if (!occupied.has(n.to)) { occupied.delete(n.from); occupied.add(n.to); done.push(n); moves.splice(i, 1); i = -1 } }
  }

  // 4. log rows that no payment will hold
  const finalHeld = new Set(occupied)
  const adds = Object.values(logRow).filter((x) => !finalHeld.has(up(x.receiptNo)))
  const maxNo = Math.max(0, ...[...finalHeld].map(numOf), ...Object.keys(seen).map(numOf))
  return { numberMoves: done, fixes, adds, left, nextNo: maxNo + 1 }
}
