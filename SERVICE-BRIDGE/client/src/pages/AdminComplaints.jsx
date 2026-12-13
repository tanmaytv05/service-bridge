import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

const STATUSES = ['', 'OPEN', 'UNDER_INVESTIGATION', 'RESOLVED', 'REJECTED'];

export default function AdminComplaints() {
  const { user } = useAuth();
  const { t } = useLang();
  const [status, setStatus] = useState('OPEN');
  const [items, setItems] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [msg, setMsg] = useState('');
  const load = () => {
    api.get('/complaints', { params: status ? { status } : {} }).then((r) => setItems(r.data.data.items)).catch((e) => setMsg(errorText(e)));
    api.get('/support').then((r) => setTickets(r.data.data.items || [])).catch(() => {});
  };
  useEffect(() => { load(); }, [status]);
  async function move(id, next, askNote) {
    let decision;
    if (askNote) { decision = window.prompt('Decision note (visible to the person who complained)'); if (!decision) return; }
    setMsg('');
    try { await api.patch(`/complaints/${id}`, { status: next, decision }); await load(); } catch (e) { setMsg(errorText(e)); }
  }
  async function replyTicket(id, nextStatus) {
    let adminReply;
    if (nextStatus === 'RESOLVED') {
      adminReply = window.prompt('Support reply (visible to the customer/professional)');
      if (!adminReply) return;
    }
    setMsg('');
    try { await api.patch(`/support/${id}`, { status: nextStatus, ...(adminReply ? { adminReply } : {}) }); await load(); }
    catch (e) { setMsg(errorText(e)); }
  }
  return (
    <main className="wrap">
      <Link to={user?.role === 'district_manager' ? '/manager/dashboard' : '/admin/dashboard'}>{t('backToVerification')}</Link>
      <h1>{t('complaints')}</h1>
      <label style={{ maxWidth: 260 }}>Show<select value={status} onChange={(e) => setStatus(e.target.value)}>{STATUSES.map((s) => <option key={s} value={s}>{s ? s.replace('_', ' ').toLowerCase() : 'all'}</option>)}</select></label>
      {msg && <p className="error" role="alert">{msg}</p>}
      {items.length === 0 && <p>{t('noComplaintsStatus')}</p>}
      <div className="grid" style={{ marginTop: 16 }}>
        {items.map((c) => (
          <div className="card" key={c._id}>
            <strong>{c.type.replace('_', ' ')}</strong> <span className={`badge ${c.status === 'OPEN' ? 'pending' : c.status === 'REJECTED' ? 'rejected' : ''}`}>{c.status.replace('_', ' ')}</span>
            <span>{c.description}</span>
            <small>From {c.raisedBy?.name} ({c.raisedByRole}) about {c.againstUserId?.name} · booking …{String(c.bookingId).slice(-6)}</small>
            {c.adminDecision && <small>Decision: {c.adminDecision}</small>}
            {(c.status === 'OPEN' || c.status === 'UNDER_INVESTIGATION') && (
              <div className="row">
                {c.status === 'OPEN' && <button className="btn ghost" onClick={() => move(c._id, 'UNDER_INVESTIGATION')}>{t('investigate')}</button>}
                <button className="btn" onClick={() => move(c._id, 'RESOLVED', true)}>{t('resolve')}</button>
                <button className="btn ghost" onClick={() => move(c._id, 'REJECTED', true)}>{t('reject')}</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <small>Refunds for payment disputes are handled on the Payments page.</small>

      <h2 style={{ marginTop: 28 }}>{t('customerCare')} Tickets</h2>
      {tickets.length === 0 ? (
        <p style={{ color: 'var(--mut)' }}>No customer care tickets.</p>
      ) : (
        <div className="grid" style={{ marginTop: 12 }}>
          {tickets.map((tk) => (
            <div className="card" key={tk._id}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{tk.subject}</strong>
                <span className={`badge ${tk.status === 'OPEN' ? 'pending' : tk.status === 'RESOLVED' ? 'approved' : ''}`}>
                  {tk.status.replace('_', ' ')}
                </span>
              </div>
              <small>From {tk.userId?.name} ({tk.userRole}{tk.city ? ` · ${tk.city}` : ''}) · {tk.category.replace('_', ' ')}</small>
              <span>{tk.message}</span>
              {tk.adminReply && <small>Reply: {tk.adminReply}</small>}
              {tk.status !== 'RESOLVED' && (
                <div className="row">
                  {tk.status === 'OPEN' && (
                    <button className="btn ghost" onClick={() => replyTicket(tk._id, 'IN_PROGRESS')}>Mark In Progress</button>
                  )}
                  <button className="btn" onClick={() => replyTicket(tk._id, 'RESOLVED')}>Reply & Resolve</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
