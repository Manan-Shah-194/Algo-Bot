import { redirect } from "next/navigation";

export default function AnalyticsRedirectPage() {
  redirect("/portfolio-tracking?tab=analytics");
}
