import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Floodly — Street-Level Flood Intelligence & Safe Community Aid",
  description:
    "Snap a street flood photo for instant SEA passability assessment, multilingual Voice SOS, protected neighbour coordination, and municipal flood response.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
