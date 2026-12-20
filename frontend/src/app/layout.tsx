
import type { Metadata } from "next";
import "./globals.css";
import Providers from "@/components/Providers";
import "react-toastify/dist/ReactToastify.css";

export const metadata: Metadata = {
  title: {
    default: "BuildMart | Hardware & Building Materials",
    template: "%s | BuildMart",
  },
  description:
    "Shop quality plywood, glass, laminates, hardware, tools and building materials at BuildMart.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
