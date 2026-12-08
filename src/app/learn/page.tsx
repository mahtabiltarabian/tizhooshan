import type { Metadata } from "next";
import { LearnPage } from "@/topics/LearnPage";

export const metadata: Metadata = { title: "یادگیری · جعبه‌ابزار تیزهوشان" };

export default function Learn() {
  return <LearnPage />;
}
