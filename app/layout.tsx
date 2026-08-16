import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "vbottom - Student dashboard",
  description: "Academic and productivity dashboard for VIT students",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
