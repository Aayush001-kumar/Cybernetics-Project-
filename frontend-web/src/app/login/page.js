'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Navbar } from '../../components/Navbar';
import { apiRequest } from '../../services/apiClient';
import { saveStoredSession } from '../../hooks/useAuth';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState('login'); // 'login' | 'otp' | 'register' | 'confirm'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [sessionToken, setSessionToken] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  function routeByRole(role) {
    if (role === 'admin') router.push('/admin');
    else if (role === 'doctor') router.push('/doctor');
    else router.push('/patient');
  }

  async function handleInitiateOtp(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const res = await apiRequest('/auth/login/initiate', {
        method: 'POST',
        body: { email },
      });
      setSessionToken(res.data.session);
      setMode('otp');
      setInfo('A 6-digit login code has been sent to your email.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest('/auth/login/verify', {
        method: 'POST',
        body: { email, session: sessionToken, code: otp },
      });
      saveStoredSession(res.data);
      routeByRole(res.data.user?.role);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await apiRequest('/auth/register', {
        method: 'POST',
        body: { name, email, password },
      });
      setMode('confirm');
      setInfo('Account created! Enter the verification code sent to your email.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest('/auth/confirm', {
        method: 'POST',
        body: { email, code: otp },
      });
      setMode('login');
      setOtp('');
      setInfo('Email verified! You can now sign in with Email OTP.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex gap-2 border-b border-slate-200 pb-3">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                mode === 'login' || mode === 'otp'
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Email OTP Login
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                mode === 'register' || mode === 'confirm'
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Patient Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-md bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
          )}
          {info && (
            <div className="mb-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-700">{info}</div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleInitiateOtp} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  placeholder="you@example.com"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-md bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {busy ? 'Sending OTP...' : 'Send Email OTP'}
              </button>
            </form>
          )}

          {mode === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Enter Email OTP</label>
                <input
                  type="text"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tracking-widest"
                  placeholder="123456"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-md bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {busy ? 'Verifying...' : 'Verify & Sign In'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Min 8 chars, upper, lower, number"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-md bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {busy ? 'Creating Account...' : 'Create Patient Account'}
              </button>
            </form>
          )}

          {mode === 'confirm' && (
            <form onSubmit={handleConfirm} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Verification Code</label>
                <input
                  type="text"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  placeholder="6-digit email code"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-md bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {busy ? 'Confirming...' : 'Confirm Email'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
