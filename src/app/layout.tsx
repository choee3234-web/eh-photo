import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, WindSong } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const windSong = WindSong({
  variable: "--font-script",
  weight: "500",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "네컷 스튜디오 | 감성 포토부스",
  description:
    "PC 웹캠과 스마트폰 전면 카메라로 즐기는 4컷 포토부스. 실시간 필터, 프레임 커스터마이징, 고해상도 PNG 저장 및 공유를 지원합니다.",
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
      className={`dark ${geistSans.variable} ${geistMono.variable} ${windSong.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#050507] text-zinc-100">
        {children}
      </body>
    </html>
  );
}
