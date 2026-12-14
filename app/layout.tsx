import type { Metadata, Viewport } from "next";
import "./globals.css";
import RegistrarSW from "@/components/RegistrarSW";

export const metadata: Metadata = {
  title: "Caixa Sigma",
  description: "Fechamento de caixa do Auto Posto Sigma",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Caixa Sigma", statusBarStyle: "default" },
  icons: { icon: "/icone-192.png", apple: "/icone-180.png" },
};

export const viewport: Viewport = { themeColor: "#0b5d3b", width: "device-width", initialScale: 1, maximumScale: 1 };

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <RegistrarSW />
      </body>
    </html>
  );
}
