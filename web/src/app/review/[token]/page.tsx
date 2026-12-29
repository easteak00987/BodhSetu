import type { Metadata } from "next";
import { ReviewView } from "@/components/ReviewView";

export const metadata: Metadata = {
  title: "Check a lecture - BodhSetu",
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <ReviewView token={(await params).token} />;
}
