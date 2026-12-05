'use client';

import { useCallback, useEffect, useState } from 'react';
import { Navbar } from '../../components/Navbar';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/apiClient';

export default function AdminDashboardPage() {
  const { token, ready } = useAuth({ requiredRole: 'admin' });
  const [tab, setTab] = useState('analytics');
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [msg, setMsg] = useState('');

  const loadAdminData = useCallback(async () => {
    if (!token) return;
    try {
      const [anRes, uRes, payRes, logRes] = await Promise.all([
        apiRequest('/admin/analytics', { token }),
        apiRequest('/admin/users?limit=25', { token }),
        apiRequest('/admin/payments?limit=25', { token }),
        apiRequest('/admin/audit-logs?limit=25', { token }),
      ]);
      setAnalytics(anRes.data);
      setUsers(uRes.data || []);
      setPayments(payRes.data || []);
      setAuditLogs(logRes.data || []);
    } catch (err) {
      setMsg(err.message);
    }
  }, [token]);

  useEffect(() => {
    if (ready && token) loadAdminData();
  }, [ready, token, loadAdminData]);

  async function promoteToDoctor(userId) {
    try {
      await apiRequest(`/admin/users/${userId}/role`, {
        method: 'POST',
        token,
        body: { role: 'doctor' },
      });
      setMsg('User promoted to doctor');
      loadAdminData();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function issueRefund(paymentId) {
    try {
      await apiRequest(`/payments/${paymentId}/refund`, {
        method: 'POST',
        token,
        body: { reason: 'Admin refund' },
      });
      setMsg('Refund processed via Razorpay');
      loadAdminData();
    } catch (err) {
      setMsg(err.message);
    }
  }

  const maxDaily = Math.max(1, ...(analytics?.dailyCounts || []).map((d) => d.count));
  const statusEntries = Object.entries(analytics?.statusCounts || {});
  const maxStatus = Math.max(1, ...statusEntries.map(([, c]) => c));

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900">Admin Console</h1>
        {msg && <div className="rounded-md bg-teal-50 p-3 text-sm text-teal-800">{msg}</div>}

        <div className="flex flex-wrap gap-2">
          {['analytics', 'users', 'payments', 'audit'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold uppercase ${
                tab === t ? 'bg-teal-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === 'analytics' && analytics && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Total Appointments</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{analytics.totalAppointments}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Paid Orders</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">{analytics.paymentSummary.paidCount}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Failed / Refunded</p>
                <p className="mt-1 text-2xl font-bold text-rose-700">
                  {analytics.paymentSummary.failedCount} / {analytics.paymentSummary.refundedCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Revenue</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">₹{analytics.paymentSummary.revenueInr}</p>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900">Daily Appointment Count</h2>
                <div className="mt-4 space-y-2">
                  {analytics.dailyCounts.slice(-10).map((d) => (
                    <div key={d.date} className="flex items-center gap-3 text-xs">
                      <span className="w-24 text-slate-600">{d.date}</span>
                      <div className="h-4 flex-1 rounded bg-slate-100">
                        <div
                          className="h-4 rounded bg-teal-600"
                          style={{ width: `${Math.round((d.count / maxDaily) * 100)}%` }}
                        />
                      </div>
                      <span className="w-8 text-right font-semibold">{d.count}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900">Status-wise Count</h2>
                <div className="mt-4 space-y-2">
                  {statusEntries.map(([st, count]) => (
                    <div key={st} className="flex items-center gap-3 text-xs">
                      <span className="w-28 text-slate-600">{st}</span>
                      <div className="h-4 flex-1 rounded bg-slate-100">
                        <div
                          className="h-4 rounded bg-sky-600"
                          style={{ width: `${Math.round((count / maxStatus) * 100)}%` }}
                        />
                      </div>
                      <span className="w-8 text-right font-semibold">{count}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {tab === 'users' && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            {users.map((u) => (
              <div key={u.userId} className="flex items-center justify-between border-b border-slate-100 py-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{u.name}</span> — {u.email}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={u.role} />
                  {u.role === 'patient' && (
                    <button
                      type="button"
                      onClick={() => promoteToDoctor(u.userId)}
                      className="rounded bg-teal-600 px-2.5 py-1 font-semibold text-white"
                    >
                      Make Doctor
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}

        {tab === 'payments' && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            {payments.map((p) => (
              <div key={p.paymentId} className="flex items-center justify-between border-b border-slate-100 py-2 text-xs">
                <span>{p.razorpayOrderId} • ₹{Math.round((p.amountPaise || 0) / 100)}</span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={p.status} />
                  {p.status === 'PAID' && (
                    <button
                      type="button"
                      onClick={() => issueRefund(p.paymentId)}
                      className="rounded border border-purple-400 px-2.5 py-1 font-semibold text-purple-700"
                    >
                      Refund
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}

        {tab === 'audit' && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            {auditLogs.map((l) => (
              <div key={l.auditId} className="flex items-center justify-between border-b border-slate-100 py-2 text-xs">
                <div>
                  <span className="font-semibold">{l.action}</span> by {l.actorId} ({l.actorRole}) on {l.targetType}:{l.targetId}
                </div>
                <StatusBadge status={l.outcome} />
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
