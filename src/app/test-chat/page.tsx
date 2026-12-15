import { notFound } from "next/navigation";
import { BotTestChat } from "@/components/BotTestChat";

export const dynamic = "force-dynamic";

export default function TestChatPage() {
  if (process.env.ENABLE_BOT_TEST_PAGE !== "true") {
    notFound();
  }

  return <BotTestChat />;
}
