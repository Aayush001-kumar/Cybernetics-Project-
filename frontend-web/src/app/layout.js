import '../styles/globals.css';

export const metadata = {
  title: 'CareLink — Doctor Appointments & Medical Reports',
  description: 'Serverless doctor appointment booking, digital prescriptions, and medical report management.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
