import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
      <span className="mb-4 inline-block w-fit rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-800">
        CareLink Serverless Healthcare
      </span>
      <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
        Book Doctors, Manage Medical Reports &amp; Prescriptions
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-slate-600">
        Passwordless Email OTP login, real-time appointment status updates, private encrypted
        medical reports, and instant Razorpay payments.
      </p>
      <div className="mt-8 flex flex-wrap gap-4">
        <Link
          href="/login"
          className="rounded-lg bg-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
        >
          Sign In with Email OTP
        </Link>
        <Link
          href="/doctors"
          className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Browse Doctors
        </Link>
      </div>
    </main>
  );
}
