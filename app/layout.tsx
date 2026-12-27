import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ variable: "--font", subsets: ["latin"] });

export const metadata: Metadata = { title: "WorkTrack", description: "Clock in from your phone. The server checks how far you are from the office." };
export const viewport: Viewport = { themeColor: "#d5dfe3" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={geist.variable}><body>{children}</body></html>;
}
