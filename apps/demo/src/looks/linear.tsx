import { useState } from "react";
import { MentionMenu } from "@/components/ui/mention-menu";
import { MessageComposer } from "@/components/ui/message-composer";
import { PageEditor } from "@/components/ui/page-editor";
import { people } from "./people";

const DESCRIPTION =
  "<p>The editor menus should open where the cursor is, and keys go to the menu while it's open.</p><ul><li><p>Slash menu</p></li><li><p>Mentions</p></li></ul><p></p>";

export function LinearScene() {
  const [comments, setComments] = useState<{ id: number; text: string }[]>([]);
  return (
    <div className="look-linear bg-white px-6 py-10 text-[#282a30] sm:px-16">
      <div className="mx-auto flex max-w-[680px] flex-col gap-6">
        <div className="flex items-center gap-2 text-[#8a8f98] text-[13px]">
          <span>ENG-482</span>
        </div>
        <h2 className="font-semibold text-2xl tracking-[-0.01em]">Menus open at the cursor</h2>
        <PageEditor defaultContent={DESCRIPTION} label="Issue description">
          <MentionMenu people={people} />
        </PageEditor>
        <div className="border-[#e6e6e9] border-t pt-6">
          {comments.map((c) => (
            <p key={c.id} className="mb-3 text-[15px]">
              {c.text}
            </p>
          ))}
          <MessageComposer placeholder="Leave a comment…" onSend={(t) => setComments((c) => [...c, { id: c.length, text: t }])}>
            <MentionMenu people={people} />
          </MessageComposer>
        </div>
      </div>
    </div>
  );
}
