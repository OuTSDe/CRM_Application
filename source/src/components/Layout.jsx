import React, { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom'
import HelpPanel from './HelpPanel.jsx'
import { useStore, daySums, NEEDS_BACKEND } from '../lib/store.jsx'
import { canOpen, canPage, ROLES, WORKSPACES, workspacesOf } from '../lib/perms.js'
import { setTheme } from '../lib/theme.js'
import { initials, d } from '../lib/format.js'
import { getLocation, geoCheck } from '../lib/geo.js'
import { notificationTarget } from '../lib/links.js'
import { listDrafts, clearDraft, clearAllDrafts, draftTime, DRAFT_EVENT } from '../lib/drafts.js'
import { cx, Button, Modal } from './ui.jsx'
import { useLogo } from '../lib/logo.js'

// Navigation per platform. [path, label, module, exact]
export const NAV = {
  sales: [
    { label: 'Today', items: [['/', 'Dashboard', 'crm', true], ['/crm/interactions', 'Interaction log', 'interactions'], ['/people/tasks', 'Tasks', 'tasks']] },
    { label: 'Clients', items: [['/crm/leads', 'Leads', 'leads'], ['/crm/partners', 'Channel partners', 'partners'], ['/crm/clients', 'Client 360', 'clients'], ['/crm/payments', 'Payments', 'payments'], ['/crm/documents', 'Documents', 'documents'], ['/crm/messages', 'Messages', 'messages'], ['/crm/issues', 'Issues', 'issues']] },
    { label: 'Selling', items: [['/crm/cost-sheet', 'Cost sheet', 'costSheet'], ['/crm/inventory', 'Building and parking', 'inventory'], ['/presales', 'Private viewings', 'viewings'], ['/brochure', 'e-Brochure', 'brochure'], ['/experience', 'Accord experience', 'experience']] },
    { label: 'Team', items: [['/people', 'Time', 'time', true], ['/people/team', 'Team', 'team'], ['/people/performance', 'Performance', 'performance'], ['/crm/analytics', 'Analytics', 'analytics'], ['/reports', 'Reports', 'reports'], ['/help', 'Help centre', 'help']] },
  ],
  design: [
    { label: 'Design', items: [['/', 'Overview', 'accord', true], ['/experience', 'Accord experience', 'experience'], ['/accord', 'Projects and BOQ', 'projects', true], ['/accord/residences', 'Residences', 'residences'], ['/presales/showcase', 'Design showcase', 'showcase']] },
    { label: 'Sourcing', items: [['/sourcing', 'Trips', 'sourcing', true], ['/sourcing/quotes', 'Quotes', 'sourcing'], ['/sourcing/compare', 'Compare', 'sourcing'], ['/sourcing/samples', 'Samples', 'sourcing']] },
    { label: 'Team', items: [['/people', 'Time', 'time', true], ['/people/tasks', 'Tasks', 'tasks'], ['/help', 'Help centre', 'help']] },
  ],
  vendors: [
    { label: 'Vendors', items: [['/', 'Overview', 'vendors', true], ['/vendors', 'Vendor directory', 'vendors', true], ['/apply/vendor', 'Onboarding form', 'vendors']] },
    { label: 'Sourcing', items: [['/sourcing/quotes', 'Quotes', 'sourcing'], ['/sourcing/samples', 'Samples', 'sourcing']] },
    { label: 'Team', items: [['/people', 'Time', 'time', true], ['/people/tasks', 'Tasks', 'tasks'], ['/help', 'Help centre', 'help']] },
  ],
}
// 12 Nov: Accord People. HR and admins work in it as a workspace; everyone else gets "People and policies" in their own menu.
NAV.hr = [
  { label: 'People', items: [['/', 'Overview', 'hrDesk', true], ['/hr/people', 'People', 'hrDesk'], ['/hr/leave', 'Leave', 'hrSelf'], ['/hr/attendance', 'Attendance and leave register', 'hrDesk'], ['/hr/kra', 'KRAs and reviews', 'hrSelf']] },
  { label: 'Policies', items: [['/kb', 'Knowledge base', 'kb'], ['/kb/acks', 'Acknowledgements', 'kbEdit'], ['/hr/holidays', 'Holidays', 'hrSelf']] },
  { label: 'Desk', items: [['/hr/requests', 'HR requests', 'hrSelf'], ['/hr/assets', 'Assets', 'hrDesk'], ['/hr/settings', 'HR settings', 'hrDesk']] },
  { label: 'Me', items: [['/hr', 'My HR', 'hrSelf', true], ['/people', 'Time', 'time', true], ['/people/tasks', 'Tasks', 'tasks'], ['/help', 'Help centre', 'help']] },
]
const PEOPLE = { label: 'People and policies', items: [['/hr', 'My HR', 'hrSelf', true], ['/hr/leave', 'Leave', 'hrSelf'], ['/hr/kra', 'KRAs and reviews', 'hrSelf'], ['/kb', 'Knowledge base', 'kb'], ['/hr/holidays', 'Holidays', 'hrSelf'], ['/hr/requests', 'HR requests', 'hrSelf']] }
const ADMIN = { label: 'Admin', items: [['/admin', 'Settings', 'admin', true], ['/admin/users', 'Users and access', 'admin'], ['/admin/data', 'Data and sync', 'admin'], ['/admin/cleanup', 'Data clean-up', 'admin']] }
export const STATE_LABEL = { office: 'In office', break: 'On break', site: 'Site visit', remote: 'Remote', out: 'Punched out' }
const hm = (m) => `${Math.floor((m || 0) / 60)}h ${String((m || 0) % 60).padStart(2, '0')}m`

export function useWorkspace() {
  const { user } = useStore()
  const all = workspacesOf(user)
  const [ws, setWs] = useState(() => { try { const s = localStorage.getItem('accord.ws.' + user?.id); return all.includes(s) ? s : all[0] } catch (e) { return all[0] } })
  const choose = (w) => { setWs(w); try { localStorage.setItem('accord.ws.' + user?.id, w) } catch (e) { /* */ } }
  return [all.includes(ws) ? ws : all[0], choose, all]
}

export default function Layout() {
  const { user, logout, sync, backend, punchedIn, myDay, punch, notify, db, markRead, demo, toggleDemo, settings, backendOld, serverVersion, viewAs, realUser, stopViewAs } = useStore()
  const logoSrc = useLogo(settings.brand?.logo)
  const nav = useNavigate()
  const loc = useLocation()
  const [ws, setWs, wsAll] = useWorkspace()
  const [menu, setMenu] = useState(false)
  const [theme, setT] = useState(document.documentElement.dataset.theme)
  const groups = useMemo(() => [...(NAV[ws] || []), ...(ws !== 'hr' ? [PEOPLE] : []), ...(user?.appRole === 'admin' ? [ADMIN] : [])].map((g) => ({ ...g, items: g.items.filter((i) => canPage(user, i[2])) })).filter((g) => g.items.length), [ws, user])
  const toggleTheme = () => setT(setTheme(theme === 'light' ? 'dark' : 'light'))
  useEffect(() => { setMenu(false) }, [loc.pathname])
  // the menu is a drawer now (31 Oct): hidden until the menu button is pressed; Escape or a click outside closes it
  useEffect(() => { if (!menu) return; const k = (e) => e.key === 'Escape' && setMenu(false); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [menu])
  const external = ['consultant', 'bank'].includes(user?.appRole) || user?.team === 'External'   // 5 Nov: outside people do not punch in
  const gated = !punchedIn && !external && !viewAs   // 17 Nov: no punch-in gate while an admin is viewing as someone
  useWatchers({ user, myDay, punch, notify, settings, logout: () => { logout(); nav('/') }, path: loc.pathname })
  let k = 0
  return (
    <div className={cx('shell', 'drawer', menu && 'menu-open', gated && 'gated', demo && 'demo')}>
      {menu && <div className="drawer-scrim" onClick={() => setMenu(false)} aria-hidden="true" />}
      <aside className="side" aria-label="Main">
        <div className="brand" onClick={() => nav('/')}>
          <div className="mark">A</div>
          <div><div className="brand-name">Accord</div><div className="brand-sub">{WORKSPACES[ws]?.label.replace('Accord ', '')} · Sky City</div></div>
        </div>
        {wsAll.length > 1 && <div className="ws-switch" role="tablist" aria-label="Platform">
          {wsAll.map((w) => <button key={w} type="button" role="tab" aria-selected={w === ws} className={cx(w === ws && 'on')} style={{ color: w === ws ? undefined : undefined }} onClick={() => { setWs(w); nav('/') }} title={WORKSPACES[w].label}>
            <span className="ws-dot" style={{ color: WORKSPACES[w].color }} /><span className="wst">{WORKSPACES[w].label}</span></button>)}
        </div>}
        <nav>
          {groups.map((g) => (
            <div className="nav-group" key={g.label}>
              <div className="nav-label"><span>{g.label}</span></div>
              {g.items.map(([to, label, , end]) => { k++; return <NavLink key={to + label} to={to} end={!!end} title={label} className={({ isActive }) => cx('nav-item', isActive && 'on')}>
                <span className="ni">{String(k).padStart(2, '0')}</span><span className="nt">{label}</span></NavLink> })}
            </div>))}
        </nav>
        <div className="side-foot">
          <span className={cx('sync', 's-' + sync.state)} title={sync.error || (sync.speed ? `Last check ${(sync.speed.rt / 1000).toFixed(1)} s${sync.speed.server != null ? ` (Google server ${(sync.speed.server / 1000).toFixed(1)} s, network and queue ${((sync.speed.rt - sync.speed.server) / 1000).toFixed(1)} s)` : ''} · ${sync.speed.sent} tabs changed${sync.speed.full ? ' · full refresh' : ''}` : '')}><span className="sync-t">{backend ? (sync.state === 'error' ? 'Sync error' : sync.state === 'syncing' ? 'Syncing' : 'Synced') : 'This device only'}</span></span>
          <button className="icon-btn" onClick={() => setMenu(false)} aria-label="Close menu" title="Close">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <button className="icon-btn hamb" onClick={() => setMenu(!menu)} aria-label="Menu" aria-expanded={menu}><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" /></svg></button>
          {loc.pathname !== '/' && <button type="button" className="icon-btn go-back" onClick={() => ((window.history.state?.idx ?? 0) > 0 ? nav(-1) : nav('/'))} aria-label="Go back" title="Go back (anything you typed is kept as a draft)">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg></button>}
          <button type="button" className="top-brand" onClick={() => nav('/')} aria-label="Accord: Sky City Edition, home">{logoSrc ? <img className="top-logo" src={logoSrc} alt="" /> : <span className="mark">A</span>}<span className="top-name">Accord<span className="top-ed">: Sky City Edition</span></span></button>
          <div className="crumb">{WORKSPACES[ws]?.label}</div>
          <div className="top-right">
            {myDay && <PunchStatus day={myDay} punch={punch} notify={notify} />}
            <Drafts user={user} nav={nav} path={loc.pathname + loc.search} notify={notify} />
            <Bell db={db} user={user} markRead={markRead} nav={nav} />
            <HelpPanel />
            <button className="icon-btn theme-toggle" onClick={toggleTheme} aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} title="Light or dark">
              {theme === 'light'
                ? <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M13.5 9.5A6 6 0 0 1 6.5 2.5a6 6 0 1 0 7 7z" /></svg>
                : <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><circle cx="8" cy="8" r="3" /><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3" /></svg>}
            </button>
            <UserMenu user={user} logout={() => { logout(); nav('/') }} demo={demo} toggleDemo={toggleDemo} passwords={settings.authMode === 'password'} />
          </div>
        </header>
        {viewAs && <div className="demo-band" role="alert" style={{ background: '#5b2a86', color: '#fff', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 900, borderTop: '2px solid #3b1a5a' }}><span><b>Viewing as {viewAs.name}</b> ({viewAs.appRole}{viewAs.designation ? ' · ' + viewAs.designation : ''}) · read-only, exactly what they see. Signed in as {realUser?.name}.</span><button style={{ marginLeft: 'auto', background: '#fff', color: '#5b2a86', borderColor: '#fff', fontWeight: 600 }} onClick={stopViewAs}>Back to my account</button></div>}
        {backendOld && user?.appRole === 'admin' && <div className="demo-band" role="alert"><b>The Google backend needs updating</b> · it is version {serverVersion}, this site needs {NEEDS_BACKEND}. Until then, newer features (extra access, deleting files, follow-up times) do not work on the server. In Apps Script: paste the new backend/Code.gs, then Deploy › Manage deployments › Edit › New version.</div>}
        {demo && <div className="demo-band" role="status"><b>Training mode</b> · practise freely: nothing you enter is saved to the database, no reminders or e-mails go out. Leaving training mode discards it all. <button type="button" onClick={() => toggleDemo(false)}>End training</button></div>}
        <main className="content"><Outlet context={{ ws }} /></main>
      </div>
      {gated && <PunchGate />}
    </div>
  )
}

function PunchStatus({ day, punch, notify }) {
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const box = useRef(null)
  useEffect(() => { const h = (e) => box.current && !box.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h) }, [])
  const st = day.out ? 'out' : day.state || 'office'
  const sums = daySums(day.events || [])
  const go = async (type, opt) => { try { const a = await punch(type, opt); setOpen(false); setConfirm(false); if (type === 'out') notify('Punched out. See you tomorrow.'); else if (a?.geo?.mode === 'remote' && type !== 'remote') notify(a.geo.where, 'warn') } catch (e) { notify(e.message, 'bad') } }
  const since = (day.events || []).slice(-1)[0]?.t
  return (
    <div className="rel" ref={box}>
      <button className={cx('punch', 'st-' + st)} onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}>
        <i /><span className="pt">{STATE_LABEL[st]}{since && !day.out ? ' · since ' + new Date(since).toTimeString().slice(0, 5) : ''}</span>
      </button>
      {open && <div className="menu" role="menu">
        <div className="menu-head">Today · {hm(sums.work)} worked · {hm(sums.brk)} on {sums.breaks || 0} break{sums.breaks === 1 ? '' : 's'}{day.where ? <div className="small muted" style={{ fontWeight: 400 }}>{day.where}</div> : null}</div>
        {[['office', 'In office'], ['site', 'Going on a site visit'], ['remote', 'Working remotely']].map(([t, l]) =>
          <button key={t} role="menuitem" className={cx(st === t && 'on')} onClick={() => go(t === 'office' && st === 'break' ? 'resume' : t)} disabled={st === t}><span className="ws-dot" style={{ color: `var(--${t === 'office' ? 'good' : t === 'site' ? 'info' : 'purple'})` }} />{l}</button>)}
        <div className="menu-sub">Take a break · {sums.breaks || 0} so far today</div>
        <div className="break-row">{['Lunch', 'Tea', 'Personal'].map((r) => <button key={r} role="menuitem" disabled={st === 'break'} onClick={() => go('break', { note: r })}><span className="ws-dot" style={{ color: 'var(--warn)' }} />{r}</button>)}</div>
        <hr /><button role="menuitem" className="danger" onClick={() => { setOpen(false); setConfirm(true) }}>Punch out…</button>
      </div>}
      <Modal open={confirm} onClose={() => setConfirm(false)} title="End your day?" footer={<>
        <Button onClick={() => go('break', { note: 'Break' })}>Take a break instead</Button><Button onClick={() => setConfirm(false)}>Keep working</Button>
        <Button variant="danger" onClick={() => go('out', { confirm: true })}>Yes, punch out</Button></>}>
        <p style={{ marginTop: 0 }}>You have worked <b>{hm(sums.work)}</b> today{sums.site ? `, ${hm(sums.site)} of it on site` : ''}. Breaks and site visits keep you punched in; punching out closes the day and cannot be undone from here.</p>
        <p className="small muted" style={{ marginBottom: 0 }}>Made a mistake earlier? An admin can correct the time log under Team · Time.</p>
      </Modal>
    </div>
  )
}

// 2 Nov (HR): while someone is "In office", their location is checked every 15 minutes; leaving Sky City switches them
// to Remote in the time log. A site visit gets a reminder after an hour. 30 minutes without touching Accord signs out.
function useWatchers({ user, myDay, punch, notify, settings, logout, path }) {
  const state = myDay && !myDay.out ? myDay.state || myDay.mode : null
  const since = (myDay?.events || []).slice(-1)[0]?.t
  const fence = settings.officeLat && settings.officeLng && settings.geofence !== 'Off'
  useEffect(() => {
    if (state !== 'office' || !fence) return
    const check = async () => { const loc = await getLocation(20000); const g = geoCheck(settings, loc, 'office')
      if (g.mode === 'remote') { try { await punch('remote', { note: 'Location check: ' + g.where }); notify('You seem to have left Sky City, so the time log now shows Remote. Switch back to In office when you return, or to Site visit.', 'warn') } catch (e) { /* */ } } }
    const t = setInterval(check, 15 * 60000); return () => clearInterval(t)
  }, [state, fence, settings.officeLat, settings.officeLng, settings.officeRadius]) // eslint-disable-line
  useEffect(() => {
    if (state !== 'site' || !since) return
    const due = new Date(since).getTime() + 60 * 60000, wait = Math.max(5000, due - Date.now())
    const t = setTimeout(() => { notify('You have been on a site visit for an hour. Still there? Switch back to In office from the status button when you are back.', 'warn')
      try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('Accord · site visit', { body: 'One hour on the site visit. Switch back to In office when you return.' }) } catch (e) { /* */ } }, wait)
    return () => clearTimeout(t)
  }, [state, since]) // eslint-disable-line
  useEffect(() => {
    const mins = Number(settings.idleMinutes ?? 30); if (!user || !mins || path.startsWith('/brochure')) return
    let last = Date.now(); const touch = () => { last = Date.now() }
    const ev = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll', 'wheel']; ev.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    const t = setInterval(() => { if (Date.now() - last > mins * 60000) logout() }, 30000)
    return () => { clearInterval(t); ev.forEach((e) => window.removeEventListener(e, touch)) }
  }, [user, settings.idleMinutes, path]) // eslint-disable-line
}

export function PunchGate() {
  const { user, punch, notify, myDay } = useStore()
  const [where, setWhere] = useState('office')
  const [busy, setBusy] = useState(false)
  const now = new Date()
  const { settings } = useStore()
  const go = async () => { setBusy(true); try { const a = await punch('in', { mode: where }); if (a?.geo?.mode === 'remote' && where !== 'remote') notify(a.geo.where, 'warn') } catch (e) { notify(e.message, 'bad') } finally { setBusy(false) } }
  const remote = user?.remoteAllowed === 'Yes'
  const fence = settings.officeLat && settings.officeLng && settings.geofence !== 'Off'
  return (
    <div className="gate" role="dialog" aria-modal="true" aria-label="Punch in">
      <div className="gate-card">
        <div className="label">{now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })} · {now.toTimeString().slice(0, 5)}</div>
        <h2>{myDay?.out ? 'Day closed,' : now.getHours() < 12 ? 'Good morning,' : now.getHours() < 17 ? 'Good afternoon,' : 'Good evening,'} <em>{user?.name}</em></h2>
        <p>{myDay?.out ? `You punched out at ${myDay.out}. Punch in again to keep working; the time log records both.` : 'Accord opens once you punch in. Where are you working from?'}</p>
        <div className="where">
          {[['office', 'Office'], ['site', 'Site'], ['remote', 'Remote']].map(([v, l]) => <button key={v} type="button" className={cx(where === v && 'on')} onClick={() => setWhere(v)} disabled={v === 'remote' && !remote} title={v === 'remote' && !remote ? 'Remote work is not enabled for your account' : ''}>{l}</button>)}
        </div>
        {where !== 'remote' && <p className="small" style={{ margin: 0 }}>{fence ? 'Accord checks your location: Office and Site count at Sky City; anywhere else is logged as remote.' : 'Accord records your location with the punch. Allow it when the browser asks.'}</p>}
        <Button variant="primary" size="lg" onClick={go} disabled={busy}>{busy ? (where === 'remote' ? 'Punching in…' : 'Checking location…') : 'Punch in'}</Button>
        <div className="small muted">Shift {user?.shiftStart || '09:30'} to {user?.shiftEnd || '18:30'} · {user?.workDays || 'Mon-Sat'} · stamped by the server clock when connected.</div>
      </div>
    </div>
  )
}

function Bell({ db, user, markRead, nav }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => { const h = (e) => box.current && !box.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h) }, [])
  const now = new Date().toISOString()
  const mine = (db.notifications || []).filter((n) => n.to === user?.name && (!n.dueAt || n.dueAt <= now)).sort((a, b) => String(b.dueAt || b.createdAt).localeCompare(String(a.dueAt || a.createdAt))).slice(0, 30)
  const unread = mine.filter((n) => !n.readAt)
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  // 7 Nov: open the exact lead or client the notification is about, not just the section
  const openN = (n) => { markRead([n.id]); setOpen(false); nav(notificationTarget(db, n)) }
  return (
    <div className="rel" ref={box}>
      <button className="icon-btn" onClick={() => setOpen(!open)} aria-label={`Notifications, ${unread.length} unread`}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M4 11V7a4 4 0 0 1 8 0v4l1.5 1.5h-11zM6.5 14a1.5 1.5 0 0 0 3 0" /></svg>
        {unread.length > 0 && <span className="count">{unread.length}</span>}
      </button>
      {open && <div className="menu" style={{ width: 340 }}>
        <div className="menu-head row between"><span>Notifications</span>{unread.length > 0 && <button className="btn btn-ghost btn-sm" style={{ minHeight: 28, width: 'auto' }} onClick={() => markRead(unread.map((n) => n.id))}>Mark all read</button>}</div>
        {perm === 'default' && <button onClick={() => Notification.requestPermission()}>Turn on reminders on this device</button>}
        <div style={{ maxHeight: 380, overflow: 'auto' }}>
          {!mine.length && <div className="empty small">Nothing yet. Follow-ups and tasks assigned to you appear here on their due date.</div>}
          {mine.map((n) => <a key={n.id} href="#" className={cx('notif-item', !n.readAt && 'unread')} onClick={(e) => { e.preventDefault(); openN(n) }}>{n.title}<small>{n.body} · {d(String(n.dueAt || n.createdAt).slice(0, 10))}</small></a>)}
        </div>
      </div>}
    </div>
  )
}

// 7 Nov: drafts menu. Lists what each person has typed and not saved, on this device, to reopen or discard.
function Drafts({ user, nav, path, notify }) {
  const [open, setOpen] = useState(false)
  const [list, setList] = useState(() => listDrafts(user?.id))
  const box = useRef(null)
  useEffect(() => { const r = () => setList(listDrafts(user?.id)); r(); window.addEventListener(DRAFT_EVENT, r); window.addEventListener('storage', r); return () => { window.removeEventListener(DRAFT_EVENT, r); window.removeEventListener('storage', r) } }, [user?.id, path])
  useEffect(() => { const h = (e) => box.current && !box.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h) }, [])
  if (!list.length) return null
  return (
    <div className="rel" ref={box}>
      <button className="icon-btn" onClick={() => setOpen(!open)} aria-label={`Drafts, ${list.length} saved`} title="Drafts you have not saved yet">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M4 2h5.5L12 4.5V14H4zM9.5 2v2.5H12M6 8h4M6 10.5h4" /></svg>
        <span className="count draft-count">{list.length}</span>
      </button>
      {open && <div className="menu" style={{ width: 320 }}>
        <div className="menu-head row between"><span>Drafts on this device</span><button className="btn btn-ghost btn-sm" style={{ minHeight: 28, width: 'auto' }} onClick={() => { clearAllDrafts(user?.id); setOpen(false); notify('Drafts cleared from this device') }}>Clear all</button></div>
        <div style={{ maxHeight: 360, overflow: 'auto' }}>
          {list.map((dr) => <div key={dr.key} className="notif-item draft-item">
            <a href="#" onClick={(e) => { e.preventDefault(); setOpen(false); nav(dr.route || '/') }}>{dr.label}<small>Saved {draftTime(dr.at)}</small></a>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => clearDraft(user?.id, dr.key)} aria-label={'Discard draft ' + dr.label}>Discard</button>
          </div>)}
        </div>
      </div>}
    </div>
  )
}

// 5 Nov: profile pictures. Shrunk to 160 px on this device before saving, so it fits in the sheet.
export function Avatar({ u, size }) {
  return u?.photo ? <img className="avatar avatar-img" src={u.photo} alt="" style={size ? { width: size, height: size } : undefined} /> : <span className="avatar" style={size ? { width: size, height: size } : undefined}>{initials(u?.name)}</span>
}
export const shrinkPhoto = (file) => new Promise((ok, bad) => {
  if (!file || !/^image\//.test(file.type)) return bad(new Error('Pick a photo'))
  const img = new Image(), url = URL.createObjectURL(file)
  img.onload = () => { const s = 160, c = document.createElement('canvas'); c.width = s; c.height = s; const k = Math.max(s / img.width, s / img.height), w = img.width * k, h = img.height * k
    c.getContext('2d').drawImage(img, (s - w) / 2, (s - h) / 2, w, h); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.82)) }
  img.onerror = () => bad(new Error('That photo could not be read'))
  img.src = url
})
function UserMenu({ user, logout, demo, toggleDemo, passwords }) {
  const { setPhoto: savePhoto, notify } = useStore()
  const trusted = (() => { try { return !!localStorage.getItem('accord.trust') } catch (e) { return false } })()
  const setPhoto = async (f) => { try { await savePhoto(await shrinkPhoto(f)); notify('Profile picture saved') } catch (e) { notify(e.message, 'bad') } }
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState(false)
  const box = useRef(null)
  useEffect(() => { const h = (e) => box.current && !box.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h) }, [])
  return (
    <div className="rel who" ref={box}>
      <button className="icon-btn" style={{ width: 'auto', border: 0, gap: 10, display: 'inline-flex', alignItems: 'center' }} onClick={() => setOpen(!open)} aria-haspopup="menu">
        <Avatar u={user} />
        <span className="who-txt" style={{ textAlign: 'left' }}><b>{user?.name}</b><span>{user?.designation || ROLES[user?.appRole]}</span></span>
      </button>
      {open && <div className="menu">
        <div className="menu-head">{ROLES[user?.appRole]} · @{user?.username}</div>
        <button onClick={() => { toggleDemo(!demo); setOpen(false) }}>{demo ? 'End training mode' : 'Training mode (practice, not saved)'}</button>
        <label className="menu-file">Profile picture<input type="file" accept="image/*" hidden onChange={(e) => { setOpen(false); setPhoto(e.target.files[0]) }} /></label>
        {trusted && <button onClick={() => { try { localStorage.removeItem('accord.trust') } catch (e) { /* */ } setOpen(false); notify('This device is no longer trusted. You will need the code next time.') }}>Stop trusting this device</button>}
        {passwords && <button onClick={() => { setOpen(false); setPw(true) }}>Change password</button>}
        <button onClick={() => { clearAllDrafts(user?.id); setOpen(false); notify('Your drafts on this device are cleared') }}>Clear my drafts on this device</button>
        <hr /><button className="danger" onClick={logout}>Sign out</button>
      </div>}
      {pw && <ChangePassword onDone={() => setPw(false)} />}
    </div>
  )
}

export function ChangePassword({ onDone, forced }) {
  const { changePassword, notify } = useStore()
  const [v, setV] = useState({ old: '', a: '', b: '' })
  const [err, setErr] = useState('')
  const go = async () => {
    setErr('')
    if (v.a !== v.b) return setErr('The two new passwords do not match')
    try { await changePassword(v.old, v.a); notify('Password changed'); onDone?.() } catch (e) { setErr(e.message) }
  }
  return (
    <Modal open onClose={forced ? undefined : onDone} title={forced ? 'Set your own password' : 'Change password'} footer={<>{!forced && <Button onClick={onDone}>Cancel</Button>}<Button variant="primary" onClick={go}>Save password</Button></>}>
      {forced && <p style={{ marginTop: 0 }}>You signed in with a temporary password. Choose your own before you continue: at least 8 characters, with a letter and a number.</p>}
      <div className="form fc1">
        <label className="field"><span className="field-label">{forced ? 'Temporary password' : 'Current password'}</span><input className="input" type="password" autoComplete="current-password" value={v.old} onChange={(e) => setV({ ...v, old: e.target.value })} /></label>
        <label className="field"><span className="field-label">New password</span><input className="input" type="password" autoComplete="new-password" value={v.a} onChange={(e) => setV({ ...v, a: e.target.value })} /></label>
        <label className="field"><span className="field-label">Repeat new password</span><input className="input" type="password" autoComplete="new-password" value={v.b} onChange={(e) => setV({ ...v, b: e.target.value })} /></label>
      </div>
      {err && <p className="err">{err}</p>}
    </Modal>
  )
}
