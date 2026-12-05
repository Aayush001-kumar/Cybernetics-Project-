'use client';

import Link from 'next/link';
import { useAuth } from '../hooks/useAuth';

export function Navbar({ wsConnected = false }) {
  const { user, logout } = useAuth();

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-bold text-teal-700">
            CareLink
          </Link>
          <nav className="flex items-center gap-4 text-sm font-medium text-slate-600">
            <Link href="/doctors" className="hover:text-teal-700">
              Doctors
            </Link>
            {user?.role === 'patient' && (
              <Link href="/patient" className="hover:text-teal-700">
                Patient Portal
              </Link>
            )}
            {user?.role === 'doctor' && (
              <Link href="/doctor" className="hover:text-teal-700">
                Doctor Portal
              </Link>
            )}
            {user?.role === 'admin' && (
              <Link href="/admin" className="hover:text-teal-700">
                Admin Console
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3 text-sm">
          {wsConnected && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Live
            </span>
          )}
          {user ? (
            <>
              <span className="hidden text-slate-600 sm:inline">
                {user.name || user.email} ({user.role})
              </span>
              <button
                type="button"
                onClick={logout}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Sign Out
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
