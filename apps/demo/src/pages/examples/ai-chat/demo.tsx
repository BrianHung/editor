import { AiChat } from "@/components/ai-chat";

/** A chat that answers in the browser: send a message, attach a file, stop a reply while it streams. */
export function AiChatDemo() {
  return <AiChat className="h-[28rem] w-full max-w-xl" />;
}
