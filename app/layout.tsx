import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fathom — know your company to its depths",
  description:
    "AI onboarding assistant that dives through your company's handbook and surfaces answers with sources you can trust.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
