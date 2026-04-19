import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "hd-fs — a terminal for your knowledge",
  description:
    "Shell-style access to any indexed website or document, powered by Human Delta.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-mono antialiased">{children}</body>
    </html>
  );
}
