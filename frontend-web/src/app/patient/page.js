'use client';

import { useCallback, useEffect, useState } from 'react';
import Script from 'next/script';
import { Navbar } from '../../components/Navbar';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { useWebSocket } from '../../hooks/useWebSocket';
import { apiRequest } from '../../services/apiClient';
import { ALLOWED_REPORT_TYPES, MAX_REPORT_SIZE_BYTES } from '../../lib/constants';

export default function PatientPortalPage() {
  const { token, user, ready } = useAuth({ requiredRole: ['patient', 'admin'] });
  const [appointments, setAppointments] = useState([]);
  const [reports, setReports] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [payments, setPayments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [message, setMessage] = useState('');
  const [uploadApptId, setUploadApptId] = useState('');

  const loadAll = useCallback(async () => {
    if (!token) return;
    try {
      const [aRes, rRes, pRes, payRes, nRes] = await Promise.all([
        apiRequest('/appointments?limit=20', { token }),
        apiRequest('/reports?limit=20', { token }),
        apiRequest('/prescriptions?limit=20', { token }),
        apiRequest('/payments?limit=20', { token }),
        apiRequest('/notifications?limit=15', { token }),
      ]);
      setAppointments(aRes.data || []);
      setReports(rRes.data || []);
      setPrescriptions(pRes.data || []);
      setPayments(payRes.data || []);
      setNotifications(nRes.data || []);
      if (!uploadApptId && aRes.data?.[0]?.appointmentId) {
        setUploadApptId(aRes.data[0].appointmentId);
      }
    } catch (err) {
      setMessage(err.message);
    }
  }, [token, uploadApptId]);

  useEffect(() => {
    if (ready && token) loadAll();
  }, [ready, token, loadAll]);

  const { connected } = useWebSocket(token, (evt) => {
    if (evt?.type?.startsWith('APPOINTMENT_')) {
      setMessage(`Live update: Appointment ${evt.appointmentId} is now ${evt.status}`);
      loadAll();
    }
  });

  async function handleCancel(appointmentId) {
    try {
      await apiRequest(`/appointments/${appointmentId}/status`, {
        method: 'PATCH',
        token,
        body: { status: 'CANCELLED' },
      });
      loadAll();
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file || !uploadApptId) return;
    if (!ALLOWED_REPORT_TYPES.includes(file.type)) {
      setMessage('Only PDF, JPG, or PNG files are allowed.');
      return;
    }
    if (file.size > MAX_REPORT_SIZE_BYTES) {
      setMessage('File exceeds 5 MB limit.');
      return;
    }

    try {
      setMessage('Requesting pre-signed upload URL...');
      const init = await apiRequest('/reports/upload-url', {
        method: 'POST',
        token,
        body: {
          appointmentId: uploadApptId,
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
        },
      });

      const putRes = await fetch(init.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error('Direct S3 upload failed');

      await apiRequest(`/reports/${init.data.reportId}/confirm`, {
        method: 'POST',
        token,
      });
      setMessage('Report uploaded & verified securely!');
      loadAll();
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleDownloadReport(reportId) {
    try {
      const res = await apiRequest(`/reports/${reportId}/download-url`, { token });
      if (res.data.downloadUrl) {
        window.open(res.data.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handlePay(appt) {
    try {
      const orderRes = await apiRequest('/payments/order', {
        method: 'POST',
        token,
        body: { appointmentId: appt.appointmentId },
      });
      const { payment, razorpayKeyId } = orderRes.data;

      if (typeof window === 'undefined' || !window.Razorpay) {
        setMessage('Razorpay SDK not loaded yet. Please retry.');
        return;
      }

      const rzp = new window.Razorpay({
        key: razorpayKeyId,
        amount: payment.amountPaise,
        currency: 'INR',
        name: 'CareLink Healthcare',
        description: `Consultation with ${appt.doctorName}`,
        order_id: payment.razorpayOrderId,
        prefill: { email: user?.email || '', name: user?.name || '' },
        handler: async (response) => {
          try {
            await apiRequest('/payments/verify', {
              method: 'POST',
              token,
              body: response,
            });
            setMessage('Payment verified successfully!');
            loadAll();
          } catch (err) {
            setMessage(err.message);
          }
        },
      });

      rzp.on('payment.failed', async (resp) => {
        await apiRequest('/payments/failure', {
          method: 'POST',
          token,
          body: {
            razorpay_order_id: payment.razorpayOrderId,
            reason: resp?.error?.description || 'Payment failed',
          },
        }).catch(() => {});
        setMessage(`Payment failed: ${resp?.error?.description || 'Declined'}`);
        loadAll();
      });

      rzp.open();
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <Navbar wsConnected={connected} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Patient Portal</h1>
          <button
            type="button"
            onClick={loadAll}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            Refresh
          </button>
        </div>

        {message && (
          <div className="rounded-md bg-teal-50 p-3 text-sm text-teal-800">{message}</div>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">My Appointments</h2>
          <div className="mt-4 space-y-3">
            {appointments.map((a) => (
              <div
                key={a.appointmentId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 p-3"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {a.doctorName} ({a.specialty})
                  </p>
                  <p className="text-xs text-slate-500">
                    {new Date(a.slotStartUtc).toLocaleString()} • ₹{a.consultationFeeInr}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={a.status} />
                  {(a.status === 'PENDING' || a.status === 'CONFIRMED') && (
                    <>
                      <button
                        type="button"
                        onClick={() => handlePay(a)}
                        className="rounded bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        Pay ₹{a.consultationFeeInr}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(a.appointmentId)}
                        className="rounded border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {appointments.length === 0 && (
              <p className="text-sm text-slate-500">No appointments booked yet.</p>
            )}
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Medical Reports (Private S3)</h2>
            <div className="mt-3 space-y-2">
              <select
                value={uploadApptId}
                onChange={(e) => setUploadApptId(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="">Select appointment...</option>
                {appointments.map((a) => (
                  <option key={a.appointmentId} value={a.appointmentId}>
                    {a.doctorName} — {new Date(a.slotStartUtc).toLocaleDateString()}
                  </option>
                ))}
              </select>
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-600"
              />
              <p className="text-[11px] text-slate-500">PDF/JPG/PNG only, max 5 MB.</p>
            </div>
            <div className="mt-4 space-y-2">
              {reports.map((r) => (
                <div key={r.reportId} className="flex items-center justify-between rounded border border-slate-100 p-2 text-xs">
                  <span>{r.fileName}</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.status} />
                    {r.status === 'AVAILABLE' && (
                      <button
                        type="button"
                        onClick={() => handleDownloadReport(r.reportId)}
                        className="font-semibold text-teal-700 hover:underline"
                      >
                        Download
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Published Prescriptions</h2>
            <div className="mt-3 space-y-2">
              {prescriptions.map((p) => (
                <div key={p.prescriptionId} className="rounded border border-slate-100 p-3 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-900">{p.diagnosis}</span>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="mt-1 text-slate-600">
                    {(p.medications || []).map((m) => `${m.name} (${m.dosage})`).join(', ')}
                  </p>
                </div>
              ))}
              {prescriptions.length === 0 && (
                <p className="text-xs text-slate-500">No published prescriptions yet.</p>
              )}
            </div>
          </section>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Payments</h2>
            <div className="mt-3 space-y-2">
              {payments.map((p) => (
                <div key={p.paymentId} className="flex items-center justify-between rounded border border-slate-100 p-2 text-xs">
                  <span>Order {p.razorpayOrderId} — ₹{Math.round((p.amountPaise || 0) / 100)}</span>
                  <StatusBadge status={p.status} />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Notifications</h2>
            <div className="mt-3 space-y-2">
              {notifications.map((n) => (
                <div key={n.notificationId} className="rounded border border-slate-100 p-2 text-xs">
                  <p className="font-semibold text-slate-800">{n.title}</p>
                  <p className="text-slate-600">{n.message}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
