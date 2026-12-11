import { redirect } from "next/navigation";

export default function MAScannerRedirectPage() {
  redirect("/screener?tab=ma-scanner");
}
