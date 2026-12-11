import { redirect } from "next/navigation";

export default function DiscoverRedirectPage() {
  redirect("/screener?tab=discovery");
}
