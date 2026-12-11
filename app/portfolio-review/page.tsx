import { redirect } from "next/navigation";

export default function PortfolioReviewRedirectPage() {
  redirect("/exit-planning?tab=review");
}
