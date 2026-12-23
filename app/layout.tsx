import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Omni AI — One workspace. Every model.",
  description: "A unified AI workspace for chatting with multiple AI providers, comparing answers, and working with your files.",
  applicationName: "Omni AI",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Omni AI" },
  icons: { icon: "/icon.svg" }
};

export const viewport: Viewport = {
  themeColor: "#090a13",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
