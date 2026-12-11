import type { Metadata } from "next";
import { ContactView } from "@/components/contact/ContactView";

export const metadata: Metadata = {
  title: "Liên hệ — 11PM.Cha",
  description: "Liên hệ 11PM.Cha để đặt trà tươi thủ công, giao văn phòng và hợp tác.",
};

export default function ContactPage() {
  return <ContactView />;
}
