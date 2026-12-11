import { redirect } from "next/navigation";

export default function ChatRedirectPage() {
  redirect("/ai-assistant?tab=chat");
}
