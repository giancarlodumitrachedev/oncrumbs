import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import type { ReactNode } from "react";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { BRAND_ASSETS, SITE_CONFIG } from "@/lib/brand";
import styles from "./layout.module.css";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["700", "800", "900"],
  display: "swap",
  variable: "--font-outfit",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-inter",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: SITE_CONFIG.themeColor,
  colorScheme: "light",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.url),
  title: {
    default: SITE_CONFIG.title,
    template: `%s | ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.description,
  applicationName: SITE_CONFIG.name,
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: BRAND_ASSETS.faviconIco.src, sizes: "any" },
      { url: BRAND_ASSETS.iconSvg.src, type: BRAND_ASSETS.iconSvg.type },
    ],
    apple: [
      {
        url: BRAND_ASSETS.appleTouchIcon.src,
        sizes: `${BRAND_ASSETS.appleTouchIcon.width}x${BRAND_ASSETS.appleTouchIcon.height}`,
        type: BRAND_ASSETS.appleTouchIcon.type,
      },
    ],
  },
  openGraph: {
    type: "website",
    locale: SITE_CONFIG.locale,
    url: SITE_CONFIG.url,
    siteName: SITE_CONFIG.name,
    title: SITE_CONFIG.title,
    description: SITE_CONFIG.description,
    images: [
      {
        url: BRAND_ASSETS.ogDefault.src,
        width: BRAND_ASSETS.ogDefault.width,
        height: BRAND_ASSETS.ogDefault.height,
        alt: BRAND_ASSETS.ogDefault.alt,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_CONFIG.title,
    description: SITE_CONFIG.description,
    images: [BRAND_ASSETS.ogDefault.src],
  },
  robots: {
    index: true,
    follow: true,
  },
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en" className={`${outfit.variable} ${inter.variable}`}>
      <body>
        <a href="#main-content" className={styles.skipLink}>
          Skip to main content
        </a>
        <div className={styles.shell}>
          <Navbar />
          <div id="main-content" className={styles.content} tabIndex={-1}>
            {children}
          </div>
          <Footer />
        </div>
      </body>
    </html>
  );
}
