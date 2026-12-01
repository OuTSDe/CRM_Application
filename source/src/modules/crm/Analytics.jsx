// Analytics (4 Nov: one page, three parts by role).
//   Leads   – sales team (sales, senior) and admins: where enquiries come from, who handles them, how far they get, why they are lost.
//   Finance – finance and admins: collections, outstanding and ageing, payment modes, entries not counted.
//   Overall – admins only: the whole project on one page.
// Everything is counted from the data already in Accord.
// 1 Dec: Leads tab rebuilt with filters on every lead field, search, compare-by table, source × stage, response times,
// call outcomes and the matching lead list (CSV). A custom period (from / to) works on all three tabs.
import React, { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../../lib/store.jsx'
import { useCrm, BOOKED } from '../../lib/calc.js'
import { canPage } from '../../lib/perms.js'
import { Page, Card, Grid, Stat, Seg } from '../../components/ui.jsx'
import { today, addDays, lakh, inr } from '../../lib/format.js'

const STAGES = ['New', 'Contacted', 'Qualified', 'Site visit scheduled', 'Site visit done', 'Negotiation', 'Token received', 'Booked']
const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '–')
const weekOf = (s) => { const x = new Date(s + 'T00:00:00'); if (isNaN(x)) return ''; const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return x.toISOString().slice(0, 10) }
const count = (list, key) => { const m = {}; list.forEach((l) => { const k = (typeof key === 'function' ? key(l) : l[key]) || 'Not set'; m[k] = (m[k] || 0) + 1 }); return Object.entries(m).sort((a, b) => b[1] - a[1]) }

function Bars({ rows, onPick, total }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  if (!rows.length) return <p className="muted" style={{ margin: 0 }}>Nothing in this period.</p>
  return rows.map(([k, v]) => <div key={k} className="bar-row" style={{ cursor: onPick ? 'pointer' : undefined }} onClick={() => onPick && onPick(k)}>
    <span title={k} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k}</span>
    <span className="bar-bg"><span className="bar" style={{ display: 'block', width: (v / max) * 100 + '%' }} /></span>
    <span className="right mono">{v}{total ? <span className="small muted"> · {pct(v, total)}</span> : null}</span></div>)
}

export const ANALYTICS_TABS = [
  { value: 'leads', label: 'Leads', key: 'analyticsLeads' },
  { value: 'finance', label: 'Finance', key: 'analyticsFinance' },
  { value: 'overall', label: 'Overall', key: 'analyticsOverall' },
]
const RANGES = [{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '365', label: '1 year' }, { value: 'all', label: 'All time' }, { value: 'custom', label: 'Custom' }]
const SUB = { leads: 'Where enquiries come from, who is handling them, how far they get and why they are lost.', finance: 'Money in, money due and how old it is, by month, mode and client.', overall: 'The whole project on one page: sales, collections and the pipeline behind them.' }

export default function Analytics() {
  const { user } = useStore()
  const [qs, setQs] = useSearchParams()
  const tabs = ANALYTICS_TABS.filter((x) => canPage(user, x.key))   // role default or ticked by an admin
  const tab = tabs.find((x) => x.value === qs.get('tab'))?.value || tabs[0]?.value
  const [range, setRange] = useState('90')
  const [cFrom, setCFrom] = useState(addDays(today(), -30)), [cTo, setCTo] = useState(today())   // 1 Dec: custom period
  if (!tabs.length) return <Page title="Analytics" back="/" backLabel="Dashboard"><div className="empty"><h3>Not part of your access</h3><p>Analytics is for the sales team, finance and admins.</p></div></Page>
  const from = range === 'all' ? '0000' : range === 'custom' ? (cFrom || '0000') : addDays(today(), -Number(range))
  const to = range === 'custom' ? cTo || '' : ''
  return (
    <Page title="Analytics" back="/" backLabel="Dashboard" subtitle={SUB[tab]} actions={<div className="row gap-s" style={{ alignItems: 'center', flexWrap: 'wrap' }}><Seg value={range} onChange={setRange} options={RANGES} />{range === 'custom' && <><input className="input" type="date" value={cFrom} max={cTo || undefined} onChange={(e) => setCFrom(e.target.value)} style={{ width: 'auto' }} aria-label="From" /><span className="small muted">to</span><input className="input" type="date" value={cTo} min={cFrom || undefined} onChange={(e) => setCTo(e.target.value)} style={{ width: 'auto' }} aria-label="To" /></>}</div>}>
      {tabs.length > 1 && <div className="tabs" role="tablist">{tabs.map((x) => <button key={x.value} role="tab" aria-selected={tab === x.value} className={'tab' + (tab === x.value ? ' on' : '')} onClick={() => setQs({ tab: x.value }, { replace: true })}>{x.label}</button>)}</div>}
      {tab === 'leads' && <LeadAnalytics from={from} to={to} range={range} />}
      {tab === 'finance' && <FinanceAnalytics from={from} to={to} range={range} />}
      {tab === 'overall' && <OverallAnalytics from={from} to={to} range={range} />}
    </Page>
  )
}

// 1 Dec: Leads analytics with filters. Every lead field can be filtered (several values at once), the period can be
// custom, a search box narrows to names / phones / e-mails / notes, and every chart and table below follows the filters.
// Clicking a bar or a row adds it as a filter (drill down). The leads behind the numbers are listed and can be downloaded.
const asList = (v) => (Array.isArray(v) ? v : String(v || '').split(',').map((x) => x.trim()).filter(Boolean))
const reachedOf = (l) => (l.stage === 'Lost' || l.stage === 'Dormant' ? Math.max(STAGES.indexOf(l.lastStage || 'New'), l.svDone === 'Yes' ? 4 : 0) : STAGES.indexOf(l.stage))
const visited = (l) => l.svDone === 'Yes' || reachedOf(l) >= 4
const isOpen = (l) => !['Lost', 'Booked', 'Dormant'].includes(l.stage)
const LEAD_DIMS = [
  { k: 'source', l: 'Source', get: (l) => l.source || 'Not set' },
  { k: 'partner', l: 'Channel partner', get: (l) => l.partner || (l.source === 'Channel partner' ? 'Partner not named' : 'No partner') },
  { k: 'owner', l: 'Advisor', get: (l) => l.owner || 'Not assigned' },
  { k: 'stage', l: 'Stage', get: (l) => l.stage || 'Not set' },
  { k: 'temperature', l: 'Temperature', get: (l) => l.temperature || 'Not set' },
  { k: 'config', l: 'Configuration', get: (l) => l.config || 'Not set' },
  { k: 'budget', l: 'Budget', get: (l) => l.budget || 'Not set' },
  { k: 'purpose', l: 'Purpose', get: (l) => l.purpose || 'Not set' },
  { k: 'timeline', l: 'Buying timeline', get: (l) => l.timeline || 'Not set' },
  { k: 'city', l: 'City', get: (l) => l.city || 'City not recorded' },
  { k: 'country', l: 'Country', get: (l) => l.country || (l.city ? 'India' : 'Not recorded') },
  { k: 'visit', l: 'Site visit', get: (l) => (visited(l) ? 'Visited' : 'Not yet') },
  { k: 'lostReason', l: 'Lost reason', get: (l) => (l.stage === 'Lost' ? l.lostReason || 'Reason not recorded' : 'Not lost') },
  { k: 'month', l: 'Month captured', get: (l) => (l.date ? monthLabel(String(l.date).slice(0, 7)) : 'No date') },
]
const DIM = Object.fromEntries(LEAD_DIMS.map((x) => [x.k, x]))
const FKEY = 'accord.analytics.leadFilters'
const loadF = () => { try { return JSON.parse(sessionStorage.getItem(FKEY)) || {} } catch (e) { return {} } }
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const dayDiff = (a, b) => Math.round((new Date(String(b).slice(0, 10) + 'T00:00:00') - new Date(String(a).slice(0, 10) + 'T00:00:00')) / 864e5)
const csvCell = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`

function MultiPick({ dim, options, value, onChange }) {
  const [q, setQ] = useState('')
  const shown = options.filter(([k]) => !q || k.toLowerCase().includes(q.toLowerCase()))
  return <details className="mpick" onToggle={(e) => { if (e.currentTarget.open) document.querySelectorAll('details.mpick[open]').forEach((x) => { if (x !== e.currentTarget) x.open = false }) }}>
    <summary className={value.length ? 'on' : ''}>{dim.l}{value.length ? ` · ${value.length === 1 ? value[0] : value.length + ' chosen'}` : ''}</summary>
    <div className="mpick-pop">
      {options.length > 8 && <input className="input" placeholder={'Find ' + dim.l.toLowerCase()} value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 6 }} />}
      <div className="mpick-list">{shown.map(([k, c]) => <label key={k} className="mpick-row"><input type="checkbox" checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} /><span>{k}</span><span className="muted small">{c}</span></label>)}</div>
      {value.length > 0 && <button type="button" className="btn ghost sm" style={{ marginTop: 6 }} onClick={() => onChange([])}>Clear {dim.l.toLowerCase()}</button>}
    </div>
  </details>
}

function LeadAnalytics({ from, to, range }) {
  const { db } = useStore()
  const nav = useNavigate()
  const [by, setBy] = useState('week')
  const [f, setF] = useState(loadF)
  const [cmp, setCmp] = useState('source')
  const [sort, setSort] = useState({ k: 'n', dir: -1 })
  const [splitBy, setSplitBy] = useState('source')
  const [showAll, setShowAll] = useState(false)
  const pick = f.pick || {}, search = f.q || '', alsoVia = !!f.alsoVia
  const save = (next) => { setF(next); try { sessionStorage.setItem(FKEY, JSON.stringify(next)) } catch (e) { /* */ } }
  const setPick = (k, vals) => save({ ...f, pick: { ...pick, [k]: vals } })
  const addPick = (k, v) => { const cur = pick[k] || []; if (!cur.includes(v)) setPick(k, [...cur, v]) }
  const clearAll = () => save({})

  // interactions per lead (imported notes are not real contact)
  const ints = useMemo(() => { const m = {}; db.interactions.forEach((i) => { if (i.mode === 'Note (imported)' || !i.recordId) return; (m[i.recordId] ||= []).push(i) }); Object.values(m).forEach((a) => a.sort((x, y) => String(x.date).localeCompare(String(y.date)))); return m }, [db.interactions])
  const inPeriod = useMemo(() => db.leads.filter((l) => { const dt = String(l.date || ''); return dt >= from && (!to || dt.slice(0, 10) <= to) }), [db.leads, from, to])
  const optionsFor = (dim) => count(inPeriod, dim.get)
  const leads = useMemo(() => {
    const q = search.trim().toLowerCase(), qd = q.replace(/\D/g, '')
    return inPeriod.filter((l) => {
      for (const [k, vals] of Object.entries(pick)) {
        if (!vals || !vals.length) continue
        if (k === 'source' && alsoVia) { const all = [l.source || 'Not set', ...asList(l.sources)]; if (!vals.some((v) => all.includes(v))) return false; continue }
        if (!vals.includes(DIM[k].get(l))) return false
      }
      if (q) { const hay = [l.id, l.name, l.email, l.city, l.notes, l.partner, l.lostNote].join(' ').toLowerCase(); const phones = String((l.phone || '') + ' ' + (l.phone2 || '')).replace(/\D/g, ''); if (!hay.includes(q) && !(qd.length >= 4 && phones.includes(qd))) return false }
      return true
    })
  }, [inPeriod, pick, search, alsoVia])
  const active = Object.entries(pick).filter(([, v]) => v && v.length)

  const booked = leads.filter((l) => l.stage === 'Booked').length
  const lost = leads.filter((l) => l.stage === 'Lost')
  const open = leads.filter(isOpen)
  const visits = leads.filter(visited).length
  const t = today()
  const firstGap = leads.map((l) => (ints[l.id]?.[0] && l.date ? Math.max(0, dayDiff(l.date, ints[l.id][0].date)) : null)).filter((x) => x !== null)
  const never = leads.filter((l) => !ints[l.id]).length
  const overdue = leads.filter((l) => isOpen(l) && (ints[l.id] || []).some((i) => i.status === 'Open' && i.nextDate && i.nextDate < t)).length
  const touched = leads.length - never
  const stats = (list) => { const n = list.length, b = list.filter((l) => l.stage === 'Booked').length, v = list.filter(visited).length, c = list.filter((l) => ints[l.id]).length
    const fg = list.map((l) => (ints[l.id]?.[0] && l.date ? Math.max(0, dayDiff(l.date, ints[l.id][0].date)) : null)).filter((x) => x !== null)
    return { n, contacted: n ? c / n : 0, first: median(fg), visits: v, visitPct: n ? v / n : 0, booked: b, conv: n ? b / n : 0, lost: list.filter((l) => l.stage === 'Lost').length, open: list.filter(isOpen).length, hot: list.filter((l) => isOpen(l) && l.temperature === 'Hot').length } }
  const groups = useMemo(() => { const m = {}; leads.forEach((l) => { const k = DIM[cmp].get(l); (m[k] ||= []).push(l) }); return Object.entries(m).map(([k, list]) => ({ k, ...stats(list) })) }, [leads, cmp, ints])
  const sorted = [...groups].sort((a, b) => ((a[sort.k] ?? -1) > (b[sort.k] ?? -1) ? 1 : (a[sort.k] ?? -1) < (b[sort.k] ?? -1) ? -1 : 0) * sort.dir)
  const periods = useMemo(() => {
    const m = {}; leads.forEach((l) => { if (!l.date) return; const k = by === 'week' ? weekOf(String(l.date).slice(0, 10)) : String(l.date).slice(0, 7); if (k) m[k] = (m[k] || 0) + 1 })
    return Object.entries(m).sort((a, b) => b[0].localeCompare(a[0])).slice(0, by === 'week' ? 16 : 12)
  }, [leads, by])
  const plabel = (k) => (by === 'week' ? 'Week of ' + new Date(k).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : monthLabel(k))
  const funnel = STAGES.map((s, i) => [s, leads.filter((l) => reachedOf(l) >= i).length])
  const owners = count(leads, (l) => l.owner || 'Not assigned').map(([k, v]) => [k, v, leads.filter((l) => (l.owner || 'Not assigned') === k && l.stage === 'Booked').length])
  const sources = count(leads, 'source').map(([k, v]) => [k, v, leads.filter((l) => (l.source || 'Not set') === k && l.stage === 'Booked').length])
  const splitTop = count(leads, DIM[splitBy].get).slice(0, 6).map(([k]) => k)
  const matrixRows = count(leads, DIM[splitBy].get).slice(0, 15)
  const stageCols = [...STAGES, 'Lost', 'Dormant']
  const outcomes = count(leads.flatMap((l) => (ints[l.id] || []).filter((i) => String(i.date || '') >= from && (!to || String(i.date).slice(0, 10) <= to))), (i) => i.outcome || 'Not recorded')
  const list = [...leads].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  const lastContact = (l) => { const a = ints[l.id]; return a ? a[a.length - 1].date : '' }
  const exportCsv = () => {
    const head = ['Lead ID', 'Date', 'Name', 'Phone', 'Email', 'Source', 'Also came through', 'Channel partner', 'Advisor', 'Stage', 'Temperature', 'Configuration', 'Budget', 'Purpose', 'Timeline', 'City', 'Country', 'Site visit', 'Lost reason', 'Interactions', 'First contact', 'Last contact']
    const rows = list.map((l) => [l.id, l.date, l.name, l.phone, l.email, l.source, asList(l.sources).join('; '), l.partner, l.owner, l.stage, l.temperature, l.config, l.budget, l.purpose, l.timeline, l.city, DIM.country.get(l), visited(l) ? 'Yes' : 'No', l.lostReason, (ints[l.id] || []).length, ints[l.id]?.[0]?.date || '', lastContact(l)])
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' })); a.download = `Accord_leads_${today()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const Th = ({ k, children }) => <th className="right" style={{ cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={() => setSort((s) => ({ k, dir: s.k === k ? -s.dir : -1 }))}>{children}{sort.k === k ? (sort.dir < 0 ? ' ↓' : ' ↑') : ''}</th>
  const heat = (v, max) => ({ background: v ? `rgba(42,127,127,${0.1 + 0.6 * (v / Math.max(1, max))})` : undefined })
  const pd = (x) => (x === null || x === undefined ? '–' : x === 0 ? 'Same day' : x + ' d')

  return (
    <>
      <Card title="Filters" actions={(active.length > 0 || search || alsoVia) && <button type="button" className="btn ghost sm" onClick={clearAll}>Clear all</button>}>
        <div className="row gap-s" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="input" type="search" placeholder="Search name, phone, e-mail, lead ID or notes" value={search} onChange={(e) => save({ ...f, q: e.target.value })} style={{ minWidth: 260, flex: '1 1 260px' }} />
          {LEAD_DIMS.map((dim) => <MultiPick key={dim.k} dim={dim} options={optionsFor(dim)} value={pick[dim.k] || []} onChange={(v) => setPick(dim.k, v)} />)}
          <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={alsoVia} onChange={(e) => save({ ...f, alsoVia: e.target.checked })} /> Source also matches "Also came through"</label>
        </div>
        {active.length > 0 && <div className="chips" style={{ marginTop: 10 }}>{active.flatMap(([k, vals]) => vals.map((v) => <button key={k + v} type="button" className="chip on" title="Remove this filter" onClick={() => setPick(k, vals.filter((x) => x !== v))}>{DIM[k].l}: {v} ✕</button>))}</div>}
        <p className="small muted" style={{ margin: '10px 0 0' }}>{leads.length} of {inPeriod.length} leads in this period match. Click any bar or row below to filter by it.</p>
      </Card>
      <Grid cols={5}>
        <Stat label="Leads" value={leads.length} sub={range === 'all' ? 'all time' : range === 'custom' ? 'custom period' : 'last ' + range + ' days'} tone="info" />
        <Stat label="Contacted" value={pct(touched, leads.length)} sub={`${touched} with a real interaction`} tone="teal" />
        <Stat label="Site visits" value={visits} sub={pct(visits, leads.length) + ' of leads'} />
        <Stat label="Booked" value={booked} sub={'conversion ' + pct(booked, leads.length)} tone="good" />
        <Stat label="Lost" value={lost.length} sub={`${open.length} still open`} tone="bad" />
      </Grid>
      <Grid cols={4}>
        <Stat label="First contact (median)" value={pd(median(firstGap))} sub="from capture to first interaction" />
        <Stat label="Contacted within a day" value={pct(firstGap.filter((x) => x <= 1).length, leads.length)} sub={`${firstGap.filter((x) => x <= 1).length} leads`} tone="teal" />
        <Stat label="Never contacted" value={never} sub="no interaction logged yet" tone={never ? 'warn' : 'good'} />
        <Stat label="Follow-ups overdue" value={overdue} sub="open leads with a missed follow-up" tone={overdue ? 'bad' : 'good'} />
      </Grid>
      <Card title="Compare" pad={false} actions={<select className="input" value={cmp} onChange={(e) => setCmp(e.target.value)} style={{ width: 'auto' }}>{LEAD_DIMS.map((x) => <option key={x.k} value={x.k}>By {x.l.toLowerCase()}</option>)}</select>}>
        <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{DIM[cmp].l}</th><Th k="n">Leads</Th><Th k="contacted">Contacted</Th><Th k="first">First contact</Th><Th k="visits">Site visits</Th><Th k="visitPct">Visit rate</Th><Th k="booked">Booked</Th><Th k="conv">Conversion</Th><Th k="lost">Lost</Th><Th k="open">Open</Th><Th k="hot">Hot</Th></tr></thead>
          <tbody>{sorted.map((g) => <tr key={g.k} style={{ cursor: 'pointer' }} title="Filter by this" onClick={() => addPick(cmp, g.k)}><td>{g.k}</td><td className="right"><b>{g.n}</b></td><td className="right">{Math.round(g.contacted * 100)}%</td><td className="right">{pd(g.first)}</td><td className="right">{g.visits}</td><td className="right">{Math.round(g.visitPct * 100)}%</td><td className="right">{g.booked}</td><td className="right">{(g.conv * 100).toFixed(1)}%</td><td className="right">{g.lost}</td><td className="right">{g.open}</td><td className="right">{g.hot}</td></tr>)}
            {!sorted.length && <tr><td colSpan={11} className="muted">No leads match these filters.</td></tr>}</tbody></table></div>
      </Card>
      <div className="split">
        <Card title="New leads over time" actions={<Seg value={by} onChange={setBy} options={[{ value: 'week', label: 'By week' }, { value: 'month', label: 'By month' }]} />}><Bars rows={periods.map(([k, v]) => [plabel(k), v])} /></Card>
        <Card title="How far leads get"><Bars rows={funnel} total={leads.length} /><p className="small muted">Each step counts every lead that reached it or went further.</p></Card>
      </div>
      <Card title={`Over time, by ${DIM[splitBy].l.toLowerCase()}`} pad={false} actions={<select className="input" value={splitBy} onChange={(e) => setSplitBy(e.target.value)} style={{ width: 'auto' }}>{LEAD_DIMS.filter((x) => x.k !== 'month').map((x) => <option key={x.k} value={x.k}>Split by {x.l.toLowerCase()}</option>)}</select>}>
        {(() => { const max = Math.max(1, ...periods.flatMap(([k]) => splitTop.map((s) => leads.filter((l) => l.date && (by === 'week' ? weekOf(String(l.date).slice(0, 10)) : String(l.date).slice(0, 7)) === k && DIM[splitBy].get(l) === s).length)))
          return <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{by === 'week' ? 'Week' : 'Month'}</th>{splitTop.map((s) => <th key={s} className="right" style={{ cursor: 'pointer' }} onClick={() => addPick(splitBy, s)}>{s}</th>)}<th className="right">All</th></tr></thead>
            <tbody>{periods.map(([k, all]) => <tr key={k}><td>{plabel(k)}</td>{splitTop.map((s) => { const v = leads.filter((l) => l.date && (by === 'week' ? weekOf(String(l.date).slice(0, 10)) : String(l.date).slice(0, 7)) === k && DIM[splitBy].get(l) === s).length; return <td key={s} className="right" style={heat(v, max)}>{v || ''}</td> })}<td className="right"><b>{all}</b></td></tr>)}
              {!periods.length && <tr><td colSpan={splitTop.length + 2} className="muted">Nothing in this period.</td></tr>}</tbody></table></div> })()}
      </Card>
      <Card title={`${DIM[splitBy].l} × stage`} pad={false}>
        {(() => { const max = Math.max(1, ...matrixRows.flatMap(([r]) => stageCols.map((c) => leads.filter((l) => DIM[splitBy].get(l) === r && l.stage === c).length)))
          return <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{DIM[splitBy].l}</th>{stageCols.map((c) => <th key={c} className="right" style={{ cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={() => addPick('stage', c)}>{c}</th>)}<th className="right">All</th></tr></thead>
            <tbody>{matrixRows.map(([r, tot]) => <tr key={r}><td style={{ cursor: 'pointer' }} onClick={() => addPick(splitBy, r)}>{r}</td>{stageCols.map((c) => { const v = leads.filter((l) => DIM[splitBy].get(l) === r && l.stage === c).length; return <td key={c} className="right" style={heat(v, max)}>{v || ''}</td> })}<td className="right"><b>{tot}</b></td></tr>)}</tbody></table></div> })()}
        <p className="small muted" style={{ padding: '0 16px' }}>Leads by where they are now. Change the rows with "Split by" above.</p>
      </Card>
      <div className="split">
        <Card title="By source" pad={false}>
          <table className="table"><thead><tr><th>Source</th><th className="right">Leads</th><th className="right">Booked</th><th className="right">Conversion</th></tr></thead>
            <tbody>{sources.map(([k, v, b]) => <tr key={k} style={{ cursor: 'pointer' }} onClick={() => addPick('source', k)}><td>{k}</td><td className="right">{v}</td><td className="right">{b}</td><td className="right">{pct(b, v)}</td></tr>)}</tbody></table>
        </Card>
        <Card title="By advisor" pad={false}>
          <table className="table"><thead><tr><th>Advisor</th><th className="right">Leads</th><th className="right">Open</th><th className="right">Booked</th><th className="right">Conversion</th></tr></thead>
            <tbody>{owners.map(([k, v, b]) => <tr key={k} style={{ cursor: 'pointer' }} onClick={() => addPick('owner', k)}><td>{k}</td><td className="right">{v}</td><td className="right">{open.filter((l) => (l.owner || 'Not assigned') === k).length}</td><td className="right">{b}</td><td className="right">{pct(b, v)}</td></tr>)}</tbody></table>
        </Card>
      </div>
      <div className="split">
        <Card title="Current stage"><Bars rows={count(leads, 'stage')} total={leads.length} onPick={(k) => addPick('stage', k)} /></Card>
        <Card title="Why leads were lost"><Bars rows={count(lost, (l) => l.lostReason || 'Reason not recorded')} total={lost.length} onPick={(k) => addPick('lostReason', k)} /></Card>
      </div>
      <div className="split">
        <Card title="Call outcomes for these leads"><Bars rows={outcomes} total={outcomes.reduce((a, r) => a + r[1], 0)} /><p className="small muted">Every interaction logged in this period on the leads above.</p></Card>
        <Card title="Temperature of open leads"><Bars rows={count(open, 'temperature')} total={open.length} onPick={(k) => addPick('temperature', k)} /></Card>
      </div>
      <div className="split">
        <Card title="Wants"><Bars rows={count(leads, 'config')} total={leads.length} onPick={(k) => addPick('config', k)} /></Card>
        <Card title="Budget"><Bars rows={count(leads, DIM.budget.get)} total={leads.length} onPick={(k) => addPick('budget', k)} /></Card>
      </div>
      <div className="split">
        <Card title="Purpose"><Bars rows={count(leads, DIM.purpose.get)} total={leads.length} onPick={(k) => addPick('purpose', k)} /></Card>
        <Card title="Buying timeline"><Bars rows={count(leads, DIM.timeline.get)} total={leads.length} onPick={(k) => addPick('timeline', k)} /></Card>
      </div>
      <div className="split">
        <Card title="Where leads come from: city"><Bars rows={count(leads, (l) => l.city || 'City not recorded').slice(0, 12)} total={leads.length} onPick={(k) => addPick('city', k)} /></Card>
        <Card title="Where leads come from: country"><Bars rows={count(leads, DIM.country.get).slice(0, 10)} total={leads.length} onPick={(k) => addPick('country', k)} /></Card>
      </div>
      <Card title="By channel partner" pad={false}>
        {(() => { const cp = leads.filter((l) => l.partner || l.source === 'Channel partner'); const rows = count(cp, (l) => l.partner || 'Partner not named')
          return !rows.length ? <p className="muted" style={{ padding: 16, margin: 0 }}>No partner leads match. Pick the partner on a lead (Leads › Channel partners keeps the list and codes).</p> :
          <table className="table"><thead><tr><th>Partner</th><th className="right">Leads</th><th className="right">Site visits</th><th className="right">Booked</th><th className="right">Conversion</th></tr></thead>
            <tbody>{rows.map(([k, v]) => { const mine = cp.filter((l) => (l.partner || 'Partner not named') === k), b = mine.filter((l) => l.stage === 'Booked').length
              return <tr key={k} style={{ cursor: 'pointer' }} onClick={() => addPick('partner', k)}><td>{k}</td><td className="right">{v}</td><td className="right">{mine.filter(visited).length}</td><td className="right">{b}</td><td className="right">{pct(b, v)}</td></tr> })}</tbody></table> })()}
      </Card>
      <Card title={`The leads behind these numbers (${list.length})`} pad={false} actions={<button type="button" className="btn sm" onClick={exportCsv} disabled={!list.length}>Download CSV</button>}>
        <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>Captured</th><th>Name</th><th>Source</th><th>Advisor</th><th>Stage</th><th>Temp.</th><th>Wants</th><th>City</th><th className="right">Interactions</th><th>Last contact</th></tr></thead>
          <tbody>{(showAll ? list : list.slice(0, 50)).map((l) => <tr key={l.id} style={{ cursor: 'pointer' }} onClick={() => nav('/crm/leads/' + l.id)}><td className="mono small">{String(l.date || '').slice(0, 10)}</td><td>{l.name}</td><td>{l.source || '–'}{l.partner ? <span className="small muted"> · {l.partner}</span> : null}</td><td>{l.owner || '–'}</td><td>{l.stage}</td><td>{l.temperature || '–'}</td><td>{l.config || '–'}</td><td>{l.city || '–'}</td><td className="right">{(ints[l.id] || []).length}</td><td className="mono small">{lastContact(l) ? String(lastContact(l)).slice(0, 10) : <span className="muted">never</span>}</td></tr>)}</tbody></table></div>
        {list.length > 50 && <p style={{ padding: '8px 16px' }}><button type="button" className="btn ghost sm" onClick={() => setShowAll((x) => !x)}>{showAll ? 'Show the first 50' : `Show all ${list.length}`}</button></p>}
      </Card>
    </>
  )
}

const monthLabel = (k) => new Date(k + '-01').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
const sumBy = (list, key, val) => { const m = {}; list.forEach((x) => { const k = (typeof key === 'function' ? key(x) : x[key]) || 'Not set'; m[k] = (m[k] || 0) + val(x) }); return Object.entries(m).sort((a, b) => b[1] - a[1]) }

function MoneyBars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  if (!rows.length) return <p className="muted" style={{ margin: 0 }}>Nothing in this period.</p>
  return rows.map(([k, v]) => <div key={k} className="bar-row"><span title={k} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k}</span>
    <span className="bar-bg"><span className="bar" style={{ display: 'block', width: (v / max) * 100 + '%' }} /></span><span className="right mono">{lakh(v)}</span></div>)
}

function FinanceAnalytics({ from, to, range }) {
  const upTo = (x) => !to || String(x || '').slice(0, 10) <= to
  const { db } = useStore()
  const crm = useCrm()
  const nav = useNavigate()
  const pays = db.payments.filter((p) => String(p.date || '') >= from && upTo(p.date))
  const counted = pays.filter((p) => p.counted === 'Yes')
  const amt = (p) => Number(p.amount || 0)
  const total = counted.reduce((a, p) => a + amt(p), 0)
  const live = crm.clients.filter((c) => !['Cancelled', 'Transferred'].includes(c.status) && !c.directoryOnly)
  const due = live.filter((c) => c.outstanding > 0)
  const outTotal = due.reduce((a, c) => a + c.outstanding, 0)
  const tc = live.reduce((a, c) => a + Number(c.tc || 0), 0), recv = live.reduce((a, c) => a + Number(c.received || 0), 0)
  const months = sumBy(counted.filter((p) => p.date), (p) => String(p.date).slice(0, 7), amt).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([k, v]) => [monthLabel(k), v])
  const ageing = sumBy(due, (c) => c.age || 'Not aged', (c) => c.outstanding)
  const top = [...due].sort((a, b) => b.outstanding - a.outstanding).slice(0, 10)
  return <>
    <Grid cols={5}>
      <Stat label="Collected" value={lakh(total)} sub={`${counted.length} counted receipts · ${range === 'all' ? 'all time' : range === 'custom' ? 'custom period' : 'last ' + range + ' days'}`} tone="good" />
      <Stat label="Outstanding now" value={lakh(outTotal)} sub={`${due.length} clients, against demands raised`} tone="bad" onClick={() => nav('/crm/payments?tab=due')} />
      <Stat label="Overdue 60+ days" value={lakh(due.filter((c) => c.age === '60+ days').reduce((a, c) => a + c.outstanding, 0))} sub={`${due.filter((c) => c.age === '60+ days').length} clients`} tone="warn" />
      <Stat label="Collected of booking value" value={tc ? Math.round((recv / tc) * 100) + '%' : '–'} sub={`${lakh(recv)} of ${lakh(tc)}, live bookings`} tone="teal" />
      <Stat label="Not counted" value={pays.length - counted.length} sub="duplicates, bounced, on hold" />
    </Grid>
    <div className="split">
      <Card title="Collections by month"><MoneyBars rows={months} /></Card>
      <Card title="Outstanding by ageing"><MoneyBars rows={ageing} /></Card>
    </div>
    <div className="split">
      <Card title="By payment mode"><MoneyBars rows={sumBy(counted, 'mode', amt)} /></Card>
      <Card title="By what it was paid towards"><MoneyBars rows={sumBy(counted, 'towards', amt).slice(0, 10)} /></Card>
    </div>
    <div className="split">
      <Card title="Largest amounts due" pad={false}>
        <table className="table"><thead><tr><th>Flat</th><th>Client</th><th className="right">Outstanding</th><th>Ageing</th></tr></thead>
          <tbody>{top.map((c) => <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => nav('/crm/clients/' + c.id)}><td className="mono">{c.unit}</td><td>{c.name}</td><td className="right"><b>{inr(c.outstanding)}</b></td><td>{c.age || '–'}</td></tr>)}</tbody></table>
      </Card>
      <Card title="Funding of clients with dues"><Bars rows={count(due, (c) => c.funding || c.fundingMode)} total={due.length} /></Card>
    </div>
  </>
}

function OverallAnalytics({ from, to, range }) {
  const upTo = (x) => !to || String(x || '').slice(0, 10) <= to
  const { db } = useStore()
  const crm = useCrm()
  const nav = useNavigate()
  const live = crm.clients.filter((c) => BOOKED.includes(c.status))
  const newB = live.filter((c) => String(c.bookingDate || '') >= from && upTo(c.bookingDate))
  const value = live.reduce((a, c) => a + Number(c.tc || 0), 0), recv = live.reduce((a, c) => a + Number(c.received || 0), 0), out = live.reduce((a, c) => a + Math.max(0, c.outstanding || 0), 0)
  const leads = db.leads.filter((l) => String(l.date || '') >= from && upTo(l.date))
  const openL = db.leads.filter((l) => !['Lost', 'Booked', 'Dormant'].includes(l.stage))
  const collected = db.payments.filter((p) => p.counted === 'Yes' && String(p.date || '') >= from && upTo(p.date)).reduce((a, p) => a + Number(p.amount || 0), 0)
  const inter = db.interactions.filter((i) => String(i.date || '') >= from && upTo(i.date) && i.mode !== 'Note (imported)')
  const sold = crm.units.filter((u) => crm.byUnit[u.unit] && BOOKED.includes(crm.byUnit[u.unit].status)).length
  const bookMonths = sumBy(live.filter((c) => c.bookingDate), (c) => String(c.bookingDate).slice(0, 7), () => 1).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([k, v]) => [monthLabel(k), v])
  const people = sumBy(inter, 'by', () => 1).slice(0, 10)
  return <>
    <Grid cols={4}>
      <Stat label="Residences booked" value={<>{sold}<small> / {crm.units.length}</small></>} sub={`${newB.length} new in this period`} tone="accent" onClick={() => nav('/crm/inventory')} />
      <Stat label="Booking value" value={lakh(value)} sub="live bookings" />
      <Stat label="Collected" value={lakh(recv)} sub={`${lakh(collected)} in this period`} tone="good" />
      <Stat label="Outstanding" value={lakh(out)} sub="against demands raised" tone="bad" />
      <Stat label="Leads captured" value={leads.length} sub={range === 'all' ? 'all time' : range === 'custom' ? 'custom period' : 'last ' + range + ' days'} tone="info" />
      <Stat label="Open leads" value={openL.length} sub={`${openL.filter((l) => l.temperature === 'Hot').length} hot`} />
      <Stat label="Interactions logged" value={inter.length} sub="calls, visits and messages" tone="teal" />
      <Stat label="Open issues" value={db.issues.filter((i) => ['Open', 'In progress'].includes(i.status)).length} sub={`${db.issues.filter((i) => i.category === 'Client complaint' && i.status !== 'Resolved').length} client complaints`} tone="warn" onClick={() => nav('/crm/issues')} />
    </Grid>
    <div className="split">
      <Card title="Bookings by month"><Bars rows={bookMonths} /></Card>
      <Card title="Bookings by type"><Bars rows={count(live, (c) => c.config)} total={live.length} /></Card>
    </div>
    <div className="split">
      <Card title="Most active on the interaction log"><Bars rows={people} /></Card>
      <Card title="Bookings by customer category"><Bars rows={count(live, 'category')} total={live.length} /></Card>
    </div>
    <p className="small muted">The Leads and Finance tabs have the detail behind these figures.</p>
  </>
}
