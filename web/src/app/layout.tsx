import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ExamTithi — Official Indian Exam Notices",
  description:
    "Exam notice tracker for official Indian exams, dates, admit cards, answer keys, and results.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <div className="page-shell">
          <header className="masthead">
            <h1>ExamTithi</h1>
            <p>Official Indian exam notices &amp; timetable tracker</p>
          </header>
          <main>{children}</main>
          <footer className="site-footer">
            <p>Unofficial. Always verify on the official website.</p>
          </footer>
        </div>
      </body>
    </html>
  );
}
