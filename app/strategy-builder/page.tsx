import { redirect } from "next/navigation";

export default function StrategyBuilderRedirectPage() {
  redirect("/screener?tab=strategies");
}
