import type { Metadata } from "next";
import "./globals.css";
import "./fonts.css";
import "./faedra-theme.css";
import "maplibre-gl/dist/maplibre-gl.css";
export const metadata: Metadata = {
  title: "Stellora — Kết nối gia đình",
  description: "Không gian chia sẻ vị trí riêng tư của gia đình.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
