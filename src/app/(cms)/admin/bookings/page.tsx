import type { Metadata } from "next";
import { Bookings } from "@/admin/screens/Bookings";

export const metadata: Metadata = { title: "Bookings · Admin" };

export default function BookingsPage() {
  return <Bookings />;
}
