import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChargeGuard AI — Issuer-Adaptive Chargeback Defense",
  description:
    "Autonomous chargeback & friendly-fraud defense agent powered by Hindsight persistent agent memory.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
