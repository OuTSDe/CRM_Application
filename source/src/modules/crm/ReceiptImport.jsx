import React, { useMemo, useState } from 'react'
import { useStore } from '../../lib/store.jsx'
import { useCrm } from '../../lib/calc.js'
import { inr, d } from '../../lib/format.js'
import { Button, Card, Badge } from '../../components/ui.jsx'
import { META } from '../../lib/seed.js'
import { planRecon } from '../../lib/receiptRecon.js'
import { paymentDiff, PAY_HIGH } from './PaymentForm.jsx'

// 15 Dec: import the finance team's Excel receipt log (Yamuna_Sky_City_Payment_Receipts_log_*.xlsx, tab "RECEIPT LOG") into
// Payments. The file is read only in this browser (nothing is uploaded or sent to GitHub). Each row is compared with Accord:
// new receipts can be imported; receipts already in Accord are left alone; rows that differ or cannot be imported are listed
// with the reason so finance can fix them by hand.
// 17 Dec: the log is now the record. "Apply" also corrects Accord to it: receipt numbers Accord gave out of step with the
// log are renumbered, receipts whose residence, amount or date differ from the log are corrected (each with a reason and
// a history line), the missing receipts are added and the next receipt number is set after the log's last one.

// ── a small .xlsx reader (zip + XML), so no spreadsheet library is needed
async function unzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), files = {}
  let eocd = -1
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new Error('This is not an .xlsx file')
  let p = v.getUint32(eocd + 16, true)
  const n = v.getUint16(eocd + 10, true)
  for (let k = 0; k < n; k++) {
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true)
    const name = new TextDecoder().decode(u8.slice(p + 46, p + 46 + nl))
    const lnl = v.getUint16(off + 26, true), lel = v.getUint16(off + 28, true)
    const data = u8.slice(off + 30 + lnl + lel, off + 30 + lnl + lel + csize)
    files[name] = { method, data }
    p += 46 + nl + el + cl
  }
  const read = async (name) => {
    const f = files[name]; if (!f) return null
    if (f.method === 0) return new TextDecoder().decode(f.data)
    const s = new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return await new Response(s).text()
  }
  return { names: Object.keys(files), read }
}
const xml = (t) => new DOMParser().parseFromString(t, 'application/xml')
const colNum = (ref) => { const m = /^([A-Z]+)/.exec(ref); let n = 0; for (const c of m[1]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1 }
export async function readSheetRows(file, wanted) {
  const z = await unzip(await file.arrayBuffer())
  const wb = xml(await z.read('xl/workbook.xml')), rels = xml(await z.read('xl/_rels/workbook.xml.rels'))
  const sheets = [...wb.getElementsByTagName('sheet')].map((s) => ({ name: s.getAttribute('name'), rid: s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') }))
  const target = (rid) => { const r = [...rels.getElementsByTagName('Relationship')].find((x) => x.getAttribute('Id') === rid); const t = r?.getAttribute('Target') || ''; return t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '') }
  const ssT = await z.read('xl/sharedStrings.xml')
  const shared = ssT ? [...xml(ssT).getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent).join('')) : []
  const sheet = sheets.find((s) => s.name.trim().toUpperCase() === wanted) || sheets[0]
  const doc = xml(await z.read(target(sheet.rid)))
  return [...doc.getElementsByTagName('row')].map((r) => { const out = []; [...r.getElementsByTagName('c')].forEach((c) => {
    const t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0], isEl = c.getElementsByTagName('is')[0]
    let val = vEl ? vEl.textContent : isEl ? [...isEl.getElementsByTagName('t')].map((x) => x.textContent).join('') : ''
    if (t === 's') val = shared[Number(val)] ?? ''
    else if (!t || t === 'n') val = val === '' ? '' : Number(val)
    out[colNum(c.getAttribute('r'))] = val })
    return out })
}

// ── turning a row into a payment
const num = (x) => (typeof x === 'number' ? x : Number(String(x ?? '').replace(/[^\d.-]/g, '')) || 0)
const dateOf = (x) => { if (x === '' || x === null || x === undefined) return ''
  if (typeof x === 'number') { const dt = new Date(Math.round((x - 25569) * 864e5)); return dt.toISOString().slice(0, 10) }
  const s = String(x).trim(); let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(s); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  const t = Date.parse(s); return isNaN(t) ? '' : new Date(t + 330 * 6e4).toISOString().slice(0, 10) }
const txt = (x) => (typeof x === 'number' && Number.isInteger(x) ? String(x) : String(x ?? '').trim()).replace(/\.0$/, '')
const MODES = ['NEFT', 'RTGS', 'IMPS', 'UPI', 'Cheque', 'Demand Draft', 'Bank Transfer', 'Loan disbursement']
const modeOf = (m) => MODES.find((x) => x.toLowerCase() === String(m || '').trim().toLowerCase()) || (/^dd$/i.test(String(m || '').trim()) ? 'Demand Draft' : '')
const COLS = { receiptNo: /receipt no/i, date: /receipt date/i, unit: /unit/i, name: /client name/i, amount: /amount/i, mode: /^mode/i, instrument: /instrument \/|utr/i, instrumentDate: /instrument date/i, bank: /drawn on|bank/i, towards: /towards/i, tc: /consideration/i, remarks: /remark/i }

export default function ReceiptImport() {
  const { db, upsert, nextId, notify, user, backend, settings, setSettings } = useStore()
  const crm = useCrm()
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [pick, setPick] = useState({})
  const [show, setShow] = useState('new')
  const [fileName, setFileName] = useState('')
  const FLD = { receiptNo: 'Receipt no.', unit: 'Residence', amount: 'Amount', date: 'Date', payer: 'Received from', mode: 'Mode', instrument: 'Reference', instrumentDate: 'Instrument date', bank: 'Bank', towards: 'Towards' }
  const showV = (k, v) => (v === '' || v == null ? '–' : k === 'amount' ? inr(v) : k === 'date' || k === 'instrumentDate' ? d(v) : String(v))
  const towardsList = META.lists['Payment towards'] || ['Booking advance', 'On agreement', 'Construction milestone']
  const towardsOf = (x) => { const s = String(x || '').trim(); if (!s) return ''; if (/^booking\s*adv/i.test(s)) return 'Booking advance'
    return towardsList.find((t) => t.toLowerCase() === s.toLowerCase()) || s }

  const load = async (file) => {
    setErr(''); setRows(null); setFileName(file?.name || '')
    if (!file) return
    try {
      const all = await readSheetRows(file, 'RECEIPT LOG')
      const h = all.findIndex((r) => (r || []).some((c) => /receipt no/i.test(String(c || ''))))
      if (h < 0) throw new Error('No "Receipt No." header found. Use the RECEIPT LOG tab of the receipts log.')
      const head = all[h].map((c) => String(c || ''))
      const idx = Object.fromEntries(Object.entries(COLS).map(([k, re]) => [k, head.findIndex((c) => re.test(c))]))
      if (idx.bank === idx.instrument) idx.bank = head.findIndex((c) => /drawn on/i.test(c))
      const get = (r, k) => (idx[k] >= 0 ? r[idx[k]] : '')
      const out = []
      all.slice(h + 1).forEach((r, i) => { if (!r || !r.some((c) => c !== '' && c !== undefined && c !== null)) return
        const x = { line: h + i + 2, receiptNo: txt(get(r, 'receiptNo')).toUpperCase().replace(/\s+/g, ' '), date: dateOf(get(r, 'date')), unit: Number(num(get(r, 'unit'))) || 0, name: txt(get(r, 'name')), amount: num(get(r, 'amount')), modeRaw: txt(get(r, 'mode')), instrument: txt(get(r, 'instrument')), instrumentDate: dateOf(get(r, 'instrumentDate')), bank: txt(get(r, 'bank')), towards: towardsOf(get(r, 'towards')), tc: num(get(r, 'tc')), remarks: txt(get(r, 'remarks')) }
        if (/every cell|one row per/i.test(x.receiptNo)) return
        out.push(x) })
      setRows(out)
      setPick({})
    } catch (e) { setErr(e.message || String(e)) }
  }

  const plan = useMemo(() => rows ? planRecon(rows, db.payments, crm.byUnit, settings?.receiptNext, modeOf) : null, [rows, db.payments, crm, settings?.receiptNext])
  const checked = useMemo(() => {
    if (!rows || !plan) return []
    const seen = {}; rows.forEach((x) => { if (x.receiptNo) seen[x.receiptNo] = (seen[x.receiptNo] || 0) + 1 })
    const addSet = new Set(plan.adds.map((x) => x.line))
    const fixBy = {}; plan.fixes.forEach((f) => { if (!fixBy[f.x.line]) fixBy[f.x.line] = f }); plan.numberMoves.forEach((m) => { if (m.x) fixBy[m.x.line] = m })
    const leftBy = {}; plan.left.forEach((l) => { leftBy[l.x.line] = l.why })
    const todayS = new Date().toISOString().slice(0, 10)
    return rows.map((x) => {
      const mode = modeOf(x.modeRaw)
      const why = [], warn = []
      if (!x.amount) why.push('no amount')
      if (!x.receiptNo || !/^YSC-\d+$/i.test(x.receiptNo)) why.push(x.receiptNo ? `receipt no. "${x.receiptNo}" is not a YSC-number` : 'no receipt number')
      else if (seen[x.receiptNo] > 1) why.push(`receipt ${x.receiptNo} appears ${seen[x.receiptNo]} times in the file`)
      if (/^tds$/i.test(x.modeRaw)) why.push('TDS entry: add it as "TDS deducted" on the receipt it belongs to')
      else if (!mode && x.modeRaw) why.push(`mode "${x.modeRaw}" is not an official payment mode`)
      else if (!mode) why.length || (x.modeNote = 'no payment mode in the log: fill it in later')
      if (!x.date) why.push('no receipt date')
      else if (x.date < '2024-01-01' || x.date > todayS) warn.push(`check the date (${d(x.date)}) in the log`)
      if (!x.unit) why.push('no residence number')
      else if (!crm.byUnit[x.unit]) why.push(`residence ${x.unit} has no booking in Accord: add the booking first`)
      let status, note = ''
      if (fixBy[x.line]) { const f = fixBy[x.line]; status = 'fix'; note = (f.kind === 'fix' ? `Accord ${f.p.receiptNo}: ` : `Accord has it as ${f.from}: renumber to ${f.to}` + (Object.keys(f.set || {}).length ? '; ' : '')) + Object.entries(f.set || {}).map(([k, v]) => `${FLD[k].toLowerCase()} ${showV(k, f.p[k])} → ${showV(k, v)}`).join(', ') }
      else if (addSet.has(x.line)) { status = why.length ? 'skip' : 'new'; note = (why.length ? why : [...warn, x.modeNote].filter(Boolean)).join('; ') }
      else if (leftBy[x.line]) { status = 'differs'; note = leftBy[x.line] + ' (Accord keeps its own entry)' }
      else if (why.length) { status = 'skip'; note = why.join('; ') }
      else status = 'same'
      return { ...x, mode, status, note, warn: warn.length > 0 }
    })
  }, [rows, plan, crm])

  const counts = checked.reduce((a, x) => ({ ...a, [x.status]: (a[x.status] || 0) + 1 }), {})
  const isPicked = (x) => x.status === 'new' && (pick[x.line] ?? !x.warn)
  const chosen = checked.filter(isPicked)
  const list = checked.filter((x) => show === 'all' || x.status === show)
  const moves = plan?.numberMoves || [], fixes = plan?.fixes || []
  const moveOn = (m) => pick['m' + m.p.id] !== false, fixOn = (f) => pick['f' + f.p.id] !== false
  const nChanges = moves.filter(moveOn).length + fixes.filter(fixOn).length + chosen.length

  const reason = `Brought in line with the finance team's receipt log${fileName ? ' (' + fileName + ')' : ''}`
  const edit = (p, patch) => {
    const rec = { ...p, ...patch, rev: Number(p.rev || 0) + 1, lastEditedBy: user.name, lastEditedAt: new Date().toISOString(), editReason: reason }
    const ch = paymentDiff(p, rec)
    const r = upsert('payments', rec, { action: 'payment corrected to the Excel receipt log' })
    if (r && !backend) upsert('paymentEdits', { id: nextId('paymentEdits', 'PE-', 4), at: new Date().toISOString(), by: user.name, paymentId: rec.id, receiptNo: rec.receiptNo, unit: rec.unit, client: crm.byUnit[rec.unit]?.name || '', reason, changes: JSON.stringify(ch), high: ch.some((x) => PAY_HIGH.includes(x.field)) ? 'Yes' : 'No' }, { system: true, silent: true })
    return r
  }
  const doImport = () => {
    if (!nChanges) return
    setBusy(true)
    const cur = Object.fromEntries(db.payments.map((p) => [p.id, p]))
    let nm = 0, nf = 0, n = 0
    // receipt numbers first, in the planned order, so a number is always free before it is given
    moves.filter(moveOn).forEach((m) => { const r = edit(cur[m.p.id], { receiptNo: m.to, ...(m.park ? {} : m.set || {}) }); if (r) { cur[m.p.id] = r; nm++ } })
    fixes.filter(fixOn).forEach((f) => { const p = cur[f.p.id], patch = { ...f.set }
      if (patch.unit && p.bookingId) patch.bookingId = crm.byUnit[patch.unit]?.bookingId || p.bookingId
      const r = edit(p, patch); if (r) { cur[f.p.id] = r; nf++ } })
    chosen.forEach((x) => {
      const c = crm.byUnit[x.unit]
      const r = upsert('payments', { id: nextId('payments', 'L-', 4), receiptNo: x.receiptNo, unit: x.unit, origUnit: String(x.unit), payer: x.name || c?.name || '', date: x.date, amount: Math.round(x.amount), mode: x.mode,
        instrument: x.instrument, instrumentDate: x.instrumentDate, bank: x.bank, towards: x.towards || 'Booking advance', counted: 'Yes', tcOnReceipt: x.tc || c?.tc || '', bookingId: c?.bookingId || '',
        note: [x.remarks, `Imported from the Excel receipt log${fileName ? ' (' + fileName + ')' : ''}, row ${x.line}, by ${user.name} on ${new Date().toISOString().slice(0, 10)}.`].filter(Boolean).join(' '),
        importedFrom: 'Excel receipt log' }, { silent: true, action: 'payment imported from the Excel receipt log' })
      if (r !== null) n++
    })
    if (plan.nextNo > (Number(settings?.receiptNext) || 0)) setSettings({ receiptNext: plan.nextNo })
    setBusy(false)
    notify(`Done: ${nm} receipt number${nm === 1 ? '' : 's'} corrected, ${nf} receipt${nf === 1 ? '' : 's'} brought in line with the log, ${n} added. Next receipt number: YSC-${plan.nextNo}.`)
  }

  const tone = { new: 'info', same: 'good', fix: 'warn', differs: 'neutral', skip: 'bad' }
  const label = { new: 'To add', same: 'Already in Accord', fix: 'To correct in Accord', differs: 'Left as it is', skip: 'Cannot import' }
  return <Card title="Import receipts from the Excel receipt log" actions={rows && <span className="row gap-s">{nChanges > 0 && <Button variant="primary" disabled={busy} onClick={doImport}>{busy ? 'Applying…' : `Apply ${nChanges} change${nChanges === 1 ? '' : 's'}`}</Button>}</span>}>
    <p className="small muted" style={{ marginTop: 0 }}>Choose the receipt log (.xlsx, tab RECEIPT LOG). It is read only in this browser and is not uploaded anywhere. Each row is compared with Accord by receipt number: the log is the record. Apply renumbers receipts Accord numbered out of step with the log, corrects the residence, amount or date where Accord differs (each with a reason and a history line, admins are told), adds the missing receipts with their own numbers and dates, and sets the next receipt number after the log's last one. Untick anything you don't want.</p>
    <label className="btn"><input type="file" accept=".xlsx" hidden onChange={(e) => load(e.target.files?.[0])} />{fileName ? 'Choose another file' : 'Choose the Excel file'}</label>
    {fileName && <span className="small muted" style={{ marginLeft: 10 }}>{fileName}</span>}
    {err && <p className="note warn">{err}</p>}
    {rows && <>
      {(moves.length > 0 || fixes.length > 0) && <div style={{ marginTop: 12 }}>
        <h4 style={{ margin: '8px 0' }}>Changes to receipts already in Accord</h4>
        <table className="table dense"><thead><tr><th /><th>Receipt in Accord</th><th>Residence</th><th className="right">Amount</th><th>Date</th><th>Change</th></tr></thead><tbody>
          {moves.map((m) => <tr key={'m' + m.p.id}><td><input type="checkbox" checked={moveOn(m)} onChange={(e) => setPick({ ...pick, ['m' + m.p.id]: e.target.checked })} /></td><td className="mono">{m.from}</td><td>{m.p.unit}</td><td className="right">{inr(m.p.amount)}</td><td className="small">{d(m.p.date)}</td>
            <td>Receipt no. → <b className="mono">{m.to}</b>{!m.park && Object.entries(m.set || {}).map(([k, v]) => <div key={k} className="small">{FLD[k]}: {showV(k, m.p[k])} → <b>{showV(k, v)}</b></div>)}{m.kind === 'move' && <div className="small muted">not in the log; its number belongs to another receipt there</div>}{m.park && <div className="small muted">for a moment, to free its number</div>}</td></tr>)}
          {fixes.map((f) => <tr key={'f' + f.p.id}><td><input type="checkbox" checked={fixOn(f)} onChange={(e) => setPick({ ...pick, ['f' + f.p.id]: e.target.checked })} /></td><td className="mono">{f.p.receiptNo}</td><td>{f.p.unit || '–'}</td><td className="right">{inr(f.p.amount)}</td><td className="small">{d(f.p.date)}</td>
            <td>{Object.entries(f.set).map(([k, v]) => <div key={k} className="small">{FLD[k]}: {showV(k, f.p[k])} → <b>{showV(k, v)}</b></div>)}</td></tr>)}
        </tbody></table>
        <p className="small muted">After applying, the next receipt number is set to YSC-{plan.nextNo}.</p>
      </div>}
      <div className="chips" style={{ margin: '12px 0' }}>{[['new', counts.new], ['fix', counts.fix], ['same', counts.same], ['differs', counts.differs], ['skip', counts.skip], ['all', checked.length]].map(([k, c]) => <button key={k} type="button" className={'chip' + (show === k ? ' on' : '')} onClick={() => setShow(k)}>{k === 'all' ? 'All rows' : label[k]} · {c || 0}</button>)}</div>
      <div style={{ overflowX: 'auto' }}><table className="table dense"><thead><tr>{show === 'new' && <th />}<th>Row</th><th>Receipt</th><th>Date</th><th>Residence</th><th>Client</th><th className="right">Amount</th><th>Mode</th><th>Towards</th><th>Status</th></tr></thead>
        <tbody>{list.map((x) => <tr key={x.line}>
          {show === 'new' && <td><input type="checkbox" checked={isPicked(x)} onChange={(e) => setPick({ ...pick, [x.line]: e.target.checked })} /></td>}
          <td className="small muted">{x.line}</td><td className="mono">{x.receiptNo || '–'}</td><td className="small">{x.date ? d(x.date) : '–'}</td><td>{x.unit || '–'}</td><td>{x.name}</td><td className="right">{x.amount ? inr(x.amount) : '–'}</td><td>{x.mode || x.modeRaw || '–'}</td><td className="small">{x.towards || '–'}</td>
          <td><Badge tone={tone[x.status]}>{label[x.status]}</Badge>{x.note && <div className="small muted">{x.note}</div>}</td></tr>)}
          {!list.length && <tr><td colSpan={10} className="muted">Nothing here.</td></tr>}</tbody></table></div>
    </>}
  </Card>
}
