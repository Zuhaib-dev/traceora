import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { site } from "./docs/releases";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  applicationName: "Traceora",
  icons: { icon: "/logo.svg" },
  authors: [{ name: "Zuhaib Rashid", url: "https://zuhaibrashid.com" }],
  creator: "Zuhaib Rashid",
  verification: {
    google: "terZRkP5xAisMxUTVWZ_rW6MXSuOeuAFITryD0CBDxA",
  },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#099268",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">
        {children}
        {process.env.NODE_ENV === "production" && <Analytics />}
      </body>
    </html>
  );
}
