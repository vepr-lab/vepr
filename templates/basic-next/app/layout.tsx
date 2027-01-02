import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MfaDialogProvider } from "@/components/MfaDialog";
import { MfaSetupDialogProvider } from "@/components/MfaSetupDialog";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Vepr + Next.js Starter",
  description:
    "Starter application preconfigured with @vepr/core, @vepr/orm, and @vepr/auth.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <MfaDialogProvider>
          <MfaSetupDialogProvider>{children}</MfaSetupDialogProvider>
        </MfaDialogProvider>
      </body>
    </html>
  );
}
