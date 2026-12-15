// Inline Response: select text in a message, choose "Respond", and the
// passage (with an optional comment) rides along with your next message as a
// pill in the composer. Highlighted passages open their comment on click.
import {
  definePluginApp,
  experimental_MESSAGE_ACTION_GROUPS,
} from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import { CommentOverlay } from "./components/CommentOverlay";
import { editorStore } from "./lib/editor-store";
import { captureSelection, highlights } from "./lib/highlights";
import { RESPOND_LABEL, mountRespondShortcut } from "./lib/respond-selection";
import { mountSelectionMenu } from "./lib/selection-menu";
import { mountTouchMenuDock } from "./lib/touch-menu-dock";

const MAX_QUOTE = 20000;

export default definePluginApp((app) => {
  app.contentScripts.register({
    id: "comment-highlights",
    mount: ({ generation }) => highlights.mount(generation),
  });
  app.contentScripts.register({
    id: "respond-selection-shortcut",
    mount: () => mountRespondShortcut(),
  });
  app.contentScripts.register({
    id: "selection-menu",
    mount: () => mountSelectionMenu(),
  });
  app.contentScripts.register({
    id: "touch-menu-dock",
    mount: () => mountTouchMenuDock(),
  });

  app.slots.experimental_appOverlay({ id: "comment-card", component: CommentOverlay });

  // Only in the selection menu of an agent reply, and only where the reply's
  // thread has a composer to take the pill: no button on every message, and
  // none in timelines without a composer.
  app.slots.messageAction({
    id: "respond",
    title: RESPOND_LABEL,
    icon: "MessageSquarePlus",
    experimental_group: experimental_MESSAGE_ACTION_GROUPS.compose,
    experimental_order: 20,
    experimental_selectionItem({ message, selection, composer }) {
      const quote = selection.text.trim();
      if (composer === null || !quote) return null;
      return {
        label: RESPOND_LABEL,
        run() {
          if (quote.length > MAX_QUOTE) {
            toast.error("Select at most 20,000 characters.");
            return;
          }
          editorStore.open({
            mode: "create",
            threadId: message.threadId,
            messageId: message.id,
            // A reply's sequence is final once it stops streaming.
            messageSeq: message.experimental_settled ? message.experimental_messageSeq : undefined,
            quote,
            range: captureSelection(quote),
            composer,
          });
        },
      };
    },
  });
});
