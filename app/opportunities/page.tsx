import { redirect } from "next/navigation";

export default function OpportunitiesRedirectPage() {
  redirect("/screener?tab=opportunities");
}
