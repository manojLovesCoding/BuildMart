import type { Metadata } from "next";
import "./globals.css";
import Providers from "@/components/Providers";
import "react-toastify/dist/ReactToastify.css";

export const metadata: Metadata = {
  title: "BuildMart",
  description: "Your one-stop hardware and building materials store.",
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
