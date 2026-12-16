import type { ComposerMention, PluginComposerApi } from "@get-bb/plugin-sdk/app"
import { MENTION_PROVIDER } from "./mention-provider"

type PluginMention = Extract<ComposerMention, { kind: "plugin" }>

/**
 * `pluginId` is the id this plugin runs under (`experimental_usePluginId()`),
 * which tells its pills from those of the original Inline Comments. The
 * runtime id, not the one built in, so pills still match when the plugin is
 * installed under another id than its package name gives.
 */
export function isCommentMention(mention: ComposerMention, pluginId: string): mention is PluginMention {
  return mention.kind === "plugin" && mention.provider === MENTION_PROVIDER && mention.pluginId === pluginId
}

/** Comment ids whose pills are in the composer, in draft order. */
export function attachedCommentIds(composer: PluginComposerApi, pluginId: string): string[] {
  return composer.draft.mentions.filter((m) => isCommentMention(m, pluginId)).map((m) => m.id)
}

export function pillLabel(quote: string): string {
  const flat = quote.replace(/\s+/gu, " ").trim()
  return flat.length > 28 ? `${flat.slice(0, 26).trimEnd()}…` : flat
}

export function attachComment(composer: PluginComposerApi, id: string, quote: string) {
  const text = composer.draft.text
  const pill = { provider: MENTION_PROVIDER, id, label: pillLabel(quote) }
  const lead = text.length > 0 && !/\s$/u.test(text) ? [" "] : []
  composer.insert([...lead, pill, " "], { at: "end" })
}

/** Removes the comment's pill and the space that followed it. */
export function detachComment(composer: PluginComposerApi, pluginId: string, id: string) {
  composer.replace((current) => {
    const target = current.mentions.find((m) => isCommentMention(m, pluginId) && m.id === id)
    if (!target) return current
    const end = current.text[target.to] === " " ? target.to + 1 : target.to
    const removed = end - target.from
    return {
      text: current.text.slice(0, target.from) + current.text.slice(end),
      mentions: current.mentions
        .filter((m) => m !== target)
        .map((m) => (m.from >= end ? { ...m, from: m.from - removed, to: m.to - removed } : m))
    }
  })
}

/** Pops the comment's freshly inserted composer pill into view. */
export function popPill(id: string) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
  // The composer renders the pill on its next update.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const selector = `[contenteditable="true"] [data-prompt-mention-resource*='"itemId":"${MENTION_PROVIDER}:${id}"']`
      for (const pill of document.querySelectorAll(selector)) {
        pill.animate(
          [
            { transform: "scale(0.5)", opacity: 0, boxShadow: "0 0 0 0 rgb(96 165 250 / 0.6)" },
            { transform: "scale(1.1)", opacity: 1, offset: 0.55 },
            { transform: "scale(1)", boxShadow: "0 0 0 8px rgb(96 165 250 / 0)" }
          ],
          { duration: 460, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.2)" }
        )
      }
    })
  )
}
