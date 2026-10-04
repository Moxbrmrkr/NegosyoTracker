import { SyncStatus } from './components/SyncStatus.jsx';
import { syncStatus, synchronize } from './offline/client.js';
import React, { useEffect, useState } from 'react';
import { Check, LoaderCircle } from 'lucide-react';

import { Drawer } from './components/TransactionDrawer.jsx';
import { Sidebar } from './components/layout/Sidebar.jsx';
import { Topbar } from './components/layout/Topbar.jsx';
import { PageHeading } from './components/layout/PageHeading.jsx';
import { BottomNavigation } from './components/layout/BottomNavigation.jsx';
import { Auth } from './pages/SignInPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { TransactionsPage } from './pages/TransactionsPage.jsx';
import { CustomersPage } from './pages/CustomersPage.jsx';
import { CustomerDetail } from './pages/CustomerDetailsPage.jsx';
import { Activity } from './pages/ActivityPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { addDays } from './lib/formatters.js';
import { logout } from './services/api/authApi.js';
import { getBusinessOverview } from './services/api/businessApi.js';
import { getReport } from './services/api/reportApi.js';

import { ReportsPage } from './pages/ReportsPage.jsx';

import { overviewSelectors } from './lib/overview.js';

export function App() {
  const [sync, setSync] = useState(syncStatus);
  const [reauth, setReauth] = useState(false);
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState('Dashboard');
  const [drawer, setDrawer] = useState(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [mobile, setMobile] = useState(false);
  const [customerId, setCustomerId] = useState(null);
  const [range, setRange] = useState(null);
  const [report, setReport] = useState(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState('');
  const [period, setPeriod] = useState('This month');
  async function load() {
    try {
      const s = await getBusinessOverview();
      setState(s);
      setRange((r) => r || { from: s.today.slice(0, 8) + '01', to: s.today });
      setError('');
    } catch (e) {
      if (e.status === 401) setState(null);
      else setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (['verify', 'reset'].includes(new URLSearchParams(location.search).get('action')))
      setLoading(false);
    else load();
  }, []);
  useEffect(() => {
    const authLink = () =>
      ['verify', 'reset'].includes(new URLSearchParams(location.search).get('action'));
    const update = () => {
      if (authLink()) return;
      setSync(syncStatus());
      getBusinessOverview()
        .then(setState)
        .catch(() => {});
    };
    const connect = () => {
      if (!authLink()) synchronize();
    };
    const disconnect = () => {
      setSync((current) => ({ ...current, connected: false }));
    };
    const visible = () => {
      if (document.visibilityState === 'visible') connect();
    };
    window.addEventListener('negosyo-sync', update);
    window.addEventListener('online', connect);
    window.addEventListener('offline', disconnect);
    document.addEventListener('visibilitychange', visible);
    const timer = setInterval(connect, 60000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('negosyo-sync', update);
      window.removeEventListener('online', connect);
      window.removeEventListener('offline', disconnect);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);
  useEffect(() => {
    if (state) synchronize();
  }, [!!state]);
  function notify(t) {
    setToast(t);
    setTimeout(() => setToast(''), 4500);
  }
  async function saved() {
    setDrawer(null);
    await load();
    notify('Saved on this device. Pending sync.');
    synchronize();
  }
  useEffect(() => {
    if (!state || !range || !['Dashboard', 'Reports'].includes(page)) return;
    let alive = true;
    setReportBusy(true);
    setReportError('');
    const from = page === 'Dashboard' ? state.today.slice(0, 8) + '01' : range.from;
    const to = page === 'Dashboard' ? state.today : range.to;
    getReport(from, to)
      .then((r) => {
        if (alive) setReport(r);
      })
      .catch((e) => {
        if (alive) {
          setReport(null);
          setReportError(e.message);
        }
      })
      .finally(() => {
        if (alive) setReportBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [range, state, page]);
  if (loading)
    return (
      <div className="loading">
        <LoaderCircle className="spin" /> Opening your business…
      </div>
    );
  if (!state)
    return (
      <>
        <Auth onLogin={load} />
        {error && <div className="global-error">{error}</div>}
      </>
    );
  const { customer, outstanding, customerBalance, overdue, total } = overviewSelectors(state);
  const changePage = (p) => {
    setPage(p);
    setCustomerId(null);
    setMobile(false);
  };
  const open = (kind, extra = {}) => setDrawer({ kind, ...extra });
  async function signOut() {
    try {
      await logout();
      setState(null);
    } catch (error) {
      notify(error.message);
    }
  }

  const selected = customer(customerId);
  function datePreset(p) {
    setPeriod(p);
    const to = state.today;
    setRange({
      from: p === 'Today' ? to : p === 'This week' ? addDays(to, -6) : to.slice(0, 8) + '01',
      to,
    });
  }
  return (
    <div className="app-shell">
      {mobile && <div className="nav-overlay" onClick={() => setMobile(false)} />}
      <Sidebar
        state={state}
        mobile={mobile}
        page={page}
        outstanding={outstanding}
        customerBalance={customerBalance}
        changePage={changePage}
        onSignOut={signOut}
      />
      <div className="main-area">
        <Topbar page={page} today={state.today} setMobile={setMobile} />
        <main>
          {error && (
            <div className="notice error" role="alert">
              {error} <button onClick={load}>Retry</button>
            </div>
          )}
          <SyncStatus status={sync} onLogin={() => setReauth(true)} />
          <PageHeading page={page} selected={selected} state={state} open={open} />
          {page === 'Dashboard' && (
            <DashboardPage
              selectCustomer={(id) => {
                changePage('Customers');
                setCustomerId(id);
              }}
              state={state}
              total={total}
              open={open}
              changePage={changePage}
              customer={customer}
              outstanding={outstanding}
              overdue={overdue}
              customerBalance={customerBalance}
              report={report}
              reportBusy={reportBusy}
              reportError={reportError}
            />
          )}
          {['Sales', 'Expenses'].includes(page) && (
            <TransactionsPage
              key={page}
              refreshKey={state}
              customer={customer}
              open={open}
              type={page}
            />
          )}
          {page === 'Customers' &&
            (selected ? (
              <CustomerDetail
                key={selected.id}
                customer={selected}
                state={state}
                open={open}
                back={() => setCustomerId(null)}
              />
            ) : (
              <CustomersPage
                state={state}
                customerBalance={customerBalance}
                overdue={overdue}
                select={setCustomerId}
                open={open}
              />
            ))}
          {page === 'Reports' && (
            <ReportsPage
              state={state}
              range={range}
              period={period}
              setRange={setRange}
              setPeriod={setPeriod}
              datePreset={datePreset}
              report={report}
              reportBusy={reportBusy}
              reportError={reportError}
            />
          )}
          {page === 'Activity' && <Activity refreshKey={state} />}
          {page === 'Settings' && <SettingsPage state={state} reload={load} notify={notify} />}
          <footer className="main-footer">
            <span>Negosyo Tracker</span>
            <span>Small steps. Clearer numbers.</span>
          </footer>
        </main>
      </div>
      <BottomNavigation page={page} changePage={changePage} setMobile={setMobile} />
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
      {reauth && (
        <div className="reauth-overlay">
          <button className="button" onClick={() => setReauth(false)}>
            Back to saved records
          </button>
          <Auth
            onLogin={async () => {
              setReauth(false);
              await load();
            }}
          />
        </div>
      )}
      {drawer && (
        <Drawer drawer={drawer} state={state} onClose={() => setDrawer(null)} onSaved={saved} />
      )}
    </div>
  );
}
