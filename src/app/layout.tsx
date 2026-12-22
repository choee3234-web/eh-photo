import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "셀프 포토부스 ｜biiou-photo",
  description: "biiou-photo 스튜디오 링크를 눌러 접속하세요.",
  openGraph: {
    title: "셀프 포토부스 ｜biiou-photo",
    description: "biiou-photo 스튜디오 링크를 눌러 접속하세요.",
    url: "https://biiouphoto.vercel.app",
    siteName: "biiou-photo",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050507",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#050507] text-zinc-100">
        {children}
      </body>
    </html>
  );
}
