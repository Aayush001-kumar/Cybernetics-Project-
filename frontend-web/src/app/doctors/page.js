'use client';

import { useCallback, useEffect, useState } from 'react';
import { Navbar } from '../../components/Navbar';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';

const SPECIALTIES = [
  '',
  'Cardiology',
  'Dermatology',
  'Pediatrics',
  'Orthopedics',
  'Neurology',
  'General Medicine',
  'Gynecology',
  'Ophthalmology',
];

export default function DoctorsPage() {
  const { token } = useAuth();
  const [doctors, setDoctors] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [q, setQ] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [slotLocal, setSlotLocal] = useState('2026-12-10T10:00');
  const [reason, setReason] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const fetchDoctors = useCallback(async (cursor = null, append = false) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '12' });
      if (q) params.set('q', q);
      if (specialty) params.set('specialty', specialty);
      if (cursor) params.set('cursor', cursor);

      const res = await apiRequest(`/doctors?${params.toString()}`);
      setDoctors((prev) => (append ? [...prev, ...res.data] : res.data));
      setNextCursor(res.meta?.nextCursor || null);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [q, specialty]);

  useEffect(() => {
    fetchDoctors(null, false);
  }, [fetchDoctors]);

  async function handleBook(e) {
    e.preventDefault();
    if (!token) {
      setStatusMsg('Please sign in first to book an appointment.');
      return;
    }
    setStatusMsg('');
    try {
      const slotStartUtc = new Date(slotLocal).toISOString();
      await apiRequest('/appointments', {
        method: 'POST',
        token,
        body: {
          doctorId: selectedDoctor.doctorId,
          slotStartUtc,
          reason,
        },
      });
      setStatusMsg(`Booked appointment with ${selectedDoctor.name}!`);
      setSelectedDoctor(null);
      setReason('');
    } catch (err) {
      setStatusMsg(err.message);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900">Find a Doctor</h1>

        <div className="mt-4 flex flex-wrap gap-3">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, specialty, clinic..."
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm sm:w-72"
          />
          <select
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Specialties</option>
            {SPECIALTIES.filter(Boolean).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-md bg-teal-50 p-3 text-sm text-teal-800">{statusMsg}</div>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {doctors.map((doc) => (
            <div key={doc.doctorId} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-semibold text-slate-900">{doc.name}</h2>
                  <p className="text-xs font-medium text-teal-700">{doc.specialty}</p>
                </div>
                <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-800">
                  ₹{doc.consultationFeeInr}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600">{doc.qualification} • {doc.experienceYears} yrs exp</p>
              <p className="mt-1 text-xs text-slate-500">{doc.clinicAddress}</p>
              <button
                type="button"
                onClick={() => setSelectedDoctor(doc)}
                className="mt-4 w-full rounded-md bg-teal-600 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Book Appointment
              </button>
            </div>
          ))}
        </div>

        {nextCursor && (
          <div className="mt-6 text-center">
            <button
              type="button"
              disabled={loading}
              onClick={() => fetchDoctors(nextCursor, true)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {loading ? 'Loading...' : 'Load More Doctors'}
            </button>
          </div>
        )}

        {selectedDoctor && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <form onSubmit={handleBook} className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
              <h3 className="text-lg font-bold text-slate-900">Book {selectedDoctor.name}</h3>
              <p className="text-xs text-slate-500">Fee: ₹{selectedDoctor.consultationFeeInr}</p>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Date &amp; Time (Local)</label>
                  <input
                    type="datetime-local"
                    required
                    value={slotLocal}
                    onChange={(e) => setSlotLocal(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Reason</label>
                  <textarea
                    required
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    placeholder="Brief symptoms or visit reason"
                  />
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDoctor(null)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
