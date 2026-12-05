'use client';

import { useCallback, useEffect, useState } from 'react';
import { Navbar } from '../../components/Navbar';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { useWebSocket } from '../../hooks/useWebSocket';
import { apiRequest } from '../../services/apiClient';

export default function DoctorPortalPage() {
  const { token, user, ready } = useAuth({ requiredRole: ['doctor', 'admin'] });
  const [appointments, setAppointments] = useState([]);
  const [dayOrDate, setDayOrDate] = useState('MON');
  const [slotsText, setSlotsText] = useState('09:00,09:30,10:00,14:00');
  const [rxApptId, setRxApptId] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [medName, setMedName] = useState('');
  const [dosage, setDosage] = useState('500mg');
  const [frequency, setFrequency] = useState('BID');
  const [duration, setDuration] = useState('5 days');
  const [publishRx, setPublishRx] = useState(true);
  const [message, setMessage] = useState('');

  const loadAppointments = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiRequest('/appointments?limit=30', { token });
      setAppointments(res.data || []);
      if (!rxApptId && res.data?.[0]?.appointmentId) {
        setRxApptId(res.data[0].appointmentId);
      }
    } catch (err) {
      setMessage(err.message);
    }
  }, [token, rxApptId]);

  useEffect(() => {
    if (ready && token) loadAppointments();
  }, [ready, token, loadAppointments]);

  const { connected } = useWebSocket(token, (evt) => {
    if (evt?.type?.startsWith('APPOINTMENT_')) {
      setMessage(`Real-time update: ${evt.type}`);
      loadAppointments();
    }
  });

  async function changeStatus(appointmentId, status) {
    try {
      await apiRequest(`/appointments/${appointmentId}/status`, {
        method: 'PATCH',
        token,
        body: { status },
      });
      setMessage(`Appointment updated to ${status}`);
      loadAppointments();
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function saveAvailability(e) {
    e.preventDefault();
    try {
      const slots = slotsText.split(',').map((s) => s.trim()).filter(Boolean);
      await apiRequest(`/doctors/${user.userId}/availability`, {
        method: 'PUT',
        token,
        body: { dayOrDate, slots },
      });
      setMessage(`Saved availability for ${dayOrDate}`);
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function createPrescription(e) {
    e.preventDefault();
    try {
      await apiRequest('/prescriptions', {
        method: 'POST',
        token,
        body: {
          appointmentId: rxApptId,
          diagnosis,
          medications: [{ name: medName, dosage, frequency, duration }],
          publish: publishRx,
        },
      });
      setMessage(publishRx ? 'Prescription published!' : 'Prescription draft saved!');
      setDiagnosis('');
      setMedName('');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar wsConnected={connected} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900">Doctor Portal</h1>
        {message && (
          <div className="rounded-md bg-teal-50 p-3 text-sm text-teal-800">{message}</div>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Patient Appointments</h2>
          <div className="mt-4 space-y-3">
            {appointments.map((a) => (
              <div
                key={a.appointmentId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 p-3"
              >
                <div>
                  <p className="font-medium text-slate-900">{a.patientName || a.patientEmail}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(a.slotStartUtc).toLocaleString()} • {a.reason}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={a.status} />
                  {a.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        onClick={() => changeStatus(a.appointmentId, 'CONFIRMED')}
                        className="rounded bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => changeStatus(a.appointmentId, 'REJECTED')}
                        className="rounded border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {a.status === 'CONFIRMED' && (
                    <button
                      type="button"
                      onClick={() => changeStatus(a.appointmentId, 'COMPLETED')}
                      className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      Complete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <form onSubmit={saveAvailability} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Update Availability</h2>
            <input
              type="text"
              value={dayOrDate}
              onChange={(e) => setDayOrDate(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              placeholder="MON or 2026-12-10"
            />
            <input
              type="text"
              value={slotsText}
              onChange={(e) => setSlotsText(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              placeholder="09:00,09:30,10:00"
            />
            <button
              type="submit"
              className="rounded-md bg-teal-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Save Slots
            </button>
          </form>

          <form onSubmit={createPrescription} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Write Prescription</h2>
            <select
              value={rxApptId}
              onChange={(e) => setRxApptId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select appointment...</option>
              {appointments.map((a) => (
                <option key={a.appointmentId} value={a.appointmentId}>
                  {a.patientName} — {a.slotDate}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Diagnosis"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                placeholder="Medication"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="Dosage"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                placeholder="Frequency"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="Duration"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={publishRx}
                onChange={(e) => setPublishRx(e.target.checked)}
              />
              Publish immediately to patient
            </label>
            <button
              type="submit"
              className="rounded-md bg-teal-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Save Prescription
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
