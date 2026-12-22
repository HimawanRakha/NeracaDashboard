import { redirect } from "next/navigation";

/** Aplikasi operator lama digantikan layar kasir. */
export default function OperatorHome() {
  redirect("/kasir");
}
