import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@/game/game.css";

export const metadata: Metadata = {
  title: "Who's at the Table? · the accent party game",
  description:
    "A guest walks in and sits down. Your team figures out where they're from and says their line their way. A silly voice party game for friends.",
  openGraph: {
    title: "Who's at the Table?",
    description: "A guest walks in. Say it like them. A party game for friends.",
  },
};

export const viewport: Viewport = { themeColor: "#1e1633", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  const ads = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600&family=Nunito:wght@400;700;800&display=swap" rel="stylesheet" />
        {ads && <script async src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ads}`} crossOrigin="anonymous" />}
      </head>
      <body>{children}</body>
    </html>
  );
}
