import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { NotificationsProvider } from "@/components/notifications-provider";
import { GlobalLoaderProvider } from "@/components/global-loader";

export const metadata: Metadata = {
  title: {
    default: "MCC Smart Design Approval Platform",
    template: "%s · MCC Smart Design Approval",
  },
  description:
    "AI-assisted review of surveillance engineering designs against the MCC Manual of Standards for Surveillance Devices.",
  icons: {
    icon: "/MCC_LOGO_Transparent.png",
    apple: "/MCC_LOGO_Transparent.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('mcc-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}",
          }}
        />
        {/*
          Notifications state is owned once, at the root — ABOVE
          `app/template.tsx`. Templates remount their subtree on every
          navigation, which is exactly what was causing `/api/notifications`
          to be re-fetched on every route change. Hoisting the provider up
          here keeps a single interval alive for the whole session.
        */}
        <GlobalLoaderProvider>
          <NotificationsProvider>{children}</NotificationsProvider>
        </GlobalLoaderProvider>
      </body>
    </html>
  );
}
