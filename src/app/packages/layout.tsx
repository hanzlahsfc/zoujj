import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Packages - Zoujj",
  description: "Zoujj matchmaking platform",
};

export default function PackagesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
