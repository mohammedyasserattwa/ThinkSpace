
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from 'sonner';
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ModalProvider } from "@/components/providers/modal-provider";
import { PwaProvider } from "@/components/providers/pwa-provider";
import { LocalVaultProvider } from "@/components/providers/local-vault-provider";



const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ThinkSpace",
  description: "Your private, encrypted workspace. Local notes, no account, available offline.",
  applicationName: "ThinkSpace",
  appleWebApp: {
    capable: true,
    title: "ThinkSpace",
    statusBarStyle: "default",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
    icon: [
      {
        media: "(prefers-color-scheme: light)",
        url: "/favi_light.svg",
        href: "favi_light.svg"
      },
      {
        media: "(prefers-color-scheme: dark)",
        url: "/favi_dark.svg",
        href: "favi_dark.svg"
      }
    ]
  }
};

export const viewport: Viewport = {
  themeColor: "#1f1f1f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <LocalVaultProvider>
            <ThemeProvider
              attribute="class"
              defaultTheme="system"
              enableSystem={true}
              disableTransitionOnChange
              storageKey="thinkspace-theme"
            >
              <Toaster position="bottom-center"/>
              <PwaProvider>
                <ModalProvider />
                {children}
              </PwaProvider>
            </ThemeProvider>
        </LocalVaultProvider>
        
      </body>
    </html>
  );
}
