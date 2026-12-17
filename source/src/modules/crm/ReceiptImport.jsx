import React, { useMemo, useState } from 'react'
import { useStore } from '../../lib/store.jsx'
import { useCrm } from '../../lib/calc.js'
import { inr, d } from '../../lib/format.js'
import { Button, Card, Badge } from '../../components/ui.jsx'
import { META } from '../../lib/seed.js'

// 15 Dec: import the finance team's Excel receipt log (Yamuna_Sky_City_Payment_Receipts_log_*.xlsx, tab "RECEIPT LOG") into
// Payments. The file is read only in this browser (nothing is uploaded or sent to GitHub). Each row is compared with Accord:
// new receipts can be imported; receipts already in Accord are left alone; rows that differ or cannot be imported are listed
// with the reason so finance can fix them by hand. Nothing already in Accord is ever overwritten.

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
  const { db, upsert, nextId, notify, user } = useStore()
  const crm = useCrm()
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [pick, setPick] = useState({})
  const [show, setShow] = useState('new')
  const [fileName, setFileName] = useState('')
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

  const checked = useMemo(() => {
    if (!rows) return []
    const byNo = {}; db.payments.forEach((p) => { if (p.receiptNo) (byNo[String(p.receiptNo).toUpperCase()] ||= []).push(p) })
    const seen = {}; rows.forEach((x) => { if (x.receiptNo) seen[x.receiptNo] = (seen[x.receiptNo] || 0) + 1 })
    return rows.map((x) => {
      const mode = modeOf(x.modeRaw)
      const why = []
      if (/^#(REF|VALUE|N\/A)/i.test(String(x.amount)) || !x.amount) why.push('no amount')
      if (!x.receiptNo || !/^YSC-\d+$/i.test(x.receiptNo)) why.push(x.receiptNo ? `receipt no. "${x.receiptNo}" is not a YSC-number` : 'no receipt number')
      else if (seen[x.receiptNo] > 1) why.push(`receipt ${x.receiptNo} appears ${seen[x.receiptNo]} times in the file`)
      if (/^tds$/i.test(x.modeRaw)) why.push('TDS entry: add it as "TDS deducted" on the receipt it belongs to')
      else if (!mode) why.push(x.modeRaw ? `mode "${x.modeRaw}" is not an official payment mode` : 'no payment mode')
      if (!x.date) why.push('no receipt date')
      if (!x.unit) why.push('no residence number')
      else if (!crm.byUnit[x.unit]) why.push(`residence ${x.unit} has no booking in Accord`)
      const same = x.receiptNo ? byNo[x.receiptNo] || [] : []
      let status = 'new', note = ''
      if (same.length) {
        const p = same[0], diffs = []
        if (Number(p.unit) !== x.unit) diffs.push(`residence ${p.unit} in Accord`)
        if (Math.round(Number(p.amount)) !== Math.round(x.amount)) diffs.push(`${inr(p.amount)} in Accord`)
        if (String(p.date || '').slice(0, 10) !== x.date) diffs.push(`dated ${d(p.date)} in Accord`)
        status = diffs.length ? 'differs' : 'same'; note = diffs.join(', ')
      } else if (why.length) { status = 'skip'; note = why.join('; ') }
      else {
        const twin = db.payments.find((p) => Number(p.unit) === x.unit && Math.round(Number(p.amount)) === Math.round(x.amount) && String(p.date || '').slice(0, 10) === x.date)
        if (twin) { status = 'differs'; note = `same residence, amount and date already in Accord as ${twin.receiptNo || twin.id}` }
      }
      return { ...x, mode, status, note }
    })
  }, [rows, db.payments, crm])

  const counts = checked.reduce((a, x) => ({ ...a, [x.status]: (a[x.status] || 0) + 1 }), {})
  const isPicked = (x) => x.status === 'new' && pick[x.line] !== false
  const chosen = checked.filter(isPicked)
  const list = checked.filter((x) => show === 'all' || x.status === show)

  const doImport = () => {
    if (!chosen.length) return
    setBusy(true)
    let n = 0
    chosen.forEach((x) => {
      const c = crm.byUnit[x.unit]
      const r = upsert('payments', { id: nextId('payments', 'L-', 4), receiptNo: x.receiptNo, unit: x.unit, origUnit: String(x.unit), payer: x.name || c?.name || '', date: x.date, amount: Math.round(x.amount), mode: x.mode,
        instrument: x.instrument, instrumentDate: x.instrumentDate, bank: x.bank, towards: x.towards || 'Booking advance', counted: 'Yes', tcOnReceipt: x.tc || c?.tc || '', bookingId: c?.bookingId || '',
        note: [x.remarks, `Imported from the Excel receipt log${fileName ? ' (' + fileName + ')' : ''}, row ${x.line}, by ${user.name} on ${new Date().toISOString().slice(0, 10)}.`].filter(Boolean).join(' '),
        importedFrom: 'Excel receipt log' }, { silent: true, action: 'payment imported from the Excel receipt log' })
      if (r !== null) n++
    })
    setBusy(false)
    notify(`${n} receipt${n === 1 ? '' : 's'} imported into Payments`)
  }

  const tone = { new: 'info', same: 'good', differs: 'warn', skip: 'bad' }
  const label = { new: 'New', same: 'Already in Accord', differs: 'Differs from Accord', skip: 'Cannot import' }
  return <Card title="Import receipts from the Excel receipt log" actions={rows && <span className="row gap-s">{chosen.length > 0 && <Button variant="primary" disabled={busy} onClick={doImport}>{busy ? 'Importing…' : `Import ${chosen.length} new receipt${chosen.length === 1 ? '' : 's'}`}</Button>}</span>}>
    <p className="small muted" style={{ marginTop: 0 }}>Choose the receipt log (.xlsx, tab RECEIPT LOG). It is read only in this browser and is not uploaded anywhere. Each row is compared with Accord by receipt number: new receipts can be imported with their own receipt numbers and dates; receipts already in Accord are never changed. Rows that differ or cannot be imported are listed with the reason, to fix by hand.</p>
    <label className="btn"><input type="file" accept=".xlsx" hidden onChange={(e) => load(e.target.files?.[0])} />{fileName ? 'Choose another file' : 'Choose the Excel file'}</label>
    {fileName && <span className="small muted" style={{ marginLeft: 10 }}>{fileName}</span>}
    {err && <p className="note warn">{err}</p>}
    {rows && <>
      <div className="chips" style={{ margin: '12px 0' }}>{[['new', counts.new], ['same', counts.same], ['differs', counts.differs], ['skip', counts.skip], ['all', checked.length]].map(([k, c]) => <button key={k} type="button" className={'chip' + (show === k ? ' on' : '')} onClick={() => setShow(k)}>{k === 'all' ? 'All rows' : label[k]} · {c || 0}</button>)}</div>
      <div style={{ overflowX: 'auto' }}><table className="table dense"><thead><tr>{show === 'new' && <th />}<th>Row</th><th>Receipt</th><th>Date</th><th>Residence</th><th>Client</th><th className="right">Amount</th><th>Mode</th><th>Towards</th><th>Status</th></tr></thead>
        <tbody>{list.map((x) => <tr key={x.line}>
          {show === 'new' && <td><input type="checkbox" checked={isPicked(x)} onChange={(e) => setPick({ ...pick, [x.line]: e.target.checked })} /></td>}
          <td className="small muted">{x.line}</td><td className="mono">{x.receiptNo || '–'}</td><td className="small">{x.date ? d(x.date) : '–'}</td><td>{x.unit || '–'}</td><td>{x.name}</td><td className="right">{x.amount ? inr(x.amount) : '–'}</td><td>{x.mode || x.modeRaw || '–'}</td><td className="small">{x.towards || '–'}</td>
          <td><Badge tone={tone[x.status]}>{label[x.status]}</Badge>{x.note && <div className="small muted">{x.note}</div>}</td></tr>)}
          {!list.length && <tr><td colSpan={10} className="muted">Nothing here.</td></tr>}</tbody></table></div>
    </>}
  </Card>
}
