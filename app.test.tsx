// @vitest-environment jsdom
import { act, cleanup, fireEvent, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useComposer, type PluginComposerApi, type ThreadChatMessageReference } from "@get-bb/plugin-sdk/app"
import { experimental_makeActionContext } from "@get-bb/plugin-sdk/testing"
import { loadPluginApp, mountPluginContentScripts, renderSlot } from "@get-bb/plugin-sdk/testing/app"
import { rpcContract, type Comment } from "./contract"
import { editorStore } from "./lib/editor-store"
import { MENTION_PROVIDER } from "./lib/mention-provider"
import { isCommentMention, pillLabel } from "./lib/mentions"

const THREAD_ID = "thr_resp"

function makeMessage(overrides: Partial<ThreadChatMessageReference> = {}): ThreadChatMessageReference {
  return {
    id: "msg_1",
    threadId: THREAD_ID,
    role: "assistant",
    text: "Consider caching the parsed AST between incremental rebuilds.",
    sourceSeqEnd: 4,
    experimental_messageSeq: 4,
    experimental_settled: true,
    experimental_attachments: [],
    experimental_imageUrls: [],
    ...overrides
  }
}

function installDomShims() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    })
  })
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
}

describe("inline-response frontend", () => {
  beforeEach(() => {
    installDomShims()
    editorStore.close()
    document.body.innerHTML = ""
  })

  afterEach(() => {
    editorStore.close()
    cleanup()
    vi.restoreAllMocks()
    document.body.innerHTML = ""
  })

  it("registers content scripts, app overlay, and Respond message selection action cleanly", async () => {
    const app = await loadPluginApp(() => import("./app"))

    expect(app.contentScripts.map((script) => script.id)).toEqual([
      "comment-highlights",
      "respond-selection-shortcut",
      "selection-menu",
      "touch-menu-dock"
    ])
    expect(app.appOverlays.map((overlay) => overlay.id)).toEqual(["comment-card"])
    expect(app.messageActions).toHaveLength(1)

    const respondAction = app.messageActions[0]!
    expect(respondAction.id).toBe("respond")
    expect(respondAction.title).toBe("Respond")
    expect(respondAction.icon).toBe("MessageSquarePlus")

    // Without a composer or with blank selection, no selection item is offered.
    const noComposerCtx = experimental_makeActionContext()
    expect(
      respondAction.experimental_selectionItem?.({
        ...noComposerCtx,
        message: makeMessage(),
        requestEdit: null,
        data: undefined,
        selection: { text: "caching the parsed AST", markdown: "caching the parsed AST" }
      })
    ).toBeNull()

    // Obtain a real harness PluginComposerApi via renderSlot.
    let capturedComposer: PluginComposerApi | null = null
    function CaptureComposer() {
      capturedComposer = useComposer()
      return null
    }
    const helper = renderSlot({ component: CaptureComposer }, {}, { context: { threadId: THREAD_ID } })
    if (!capturedComposer) throw new Error("expected composer from harness")

    const withComposerCtx = experimental_makeActionContext({ composer: capturedComposer })

    expect(
      respondAction.experimental_selectionItem?.({
        ...withComposerCtx,
        message: makeMessage(),
        requestEdit: null,
        data: undefined,
        selection: { text: "   ", markdown: "   " }
      })
    ).toBeNull()

    // Settled message preserves experimental_messageSeq when opening the create card.
    const settledItem = respondAction.experimental_selectionItem?.({
      ...withComposerCtx,
      message: makeMessage({ experimental_settled: true, experimental_messageSeq: 9 }),
      requestEdit: null,
      data: undefined,
      selection: { text: "caching the parsed AST", markdown: "caching the parsed AST" }
    })
    expect(settledItem?.label).toBe("Respond")
    await settledItem?.run({ invokedFrom: "selection", confirm: () => {} })

    expect(editorStore.getSnapshot()).toMatchObject({
      mode: "create",
      threadId: THREAD_ID,
      messageId: "msg_1",
      messageSeq: 9,
      quote: "caching the parsed AST"
    })

    // Unsettled (streaming) message omits messageSeq.
    editorStore.close()
    const streamingItem = respondAction.experimental_selectionItem?.({
      ...withComposerCtx,
      message: makeMessage({ experimental_settled: false, experimental_messageSeq: 9 }),
      requestEdit: null,
      data: undefined,
      selection: { text: "caching the parsed AST", markdown: "caching the parsed AST" }
    })
    await streamingItem?.run({ invokedFrom: "selection", confirm: () => {} })
    expect(editorStore.getSnapshot()).toMatchObject({
      mode: "create",
      messageSeq: undefined
    })

    helper.lifecycle.unmount()
  })

  it("creates, edits, and deletes comments through CommentOverlay and syncs composer pills", async () => {
    const app = await loadPluginApp(() => import("./app"))
    const overlayReg = app.appOverlays[0]!
    const stored = new Map<string, Comment>()
    const savedCalls: unknown[] = []
    const deletedIds: string[] = []

    let capturedComposer: PluginComposerApi | null = null
    const OverlayComponent = overlayReg.component
    function OverlayHarness() {
      capturedComposer = useComposer()
      return <OverlayComponent />
    }

    const slot = renderSlot(
      { component: OverlayHarness },
      {},
      {
        pluginId: "inline-response",
        context: { projectId: "proj_1", threadId: THREAD_ID },
        rpc: {
          comments_get: (rawInput) => {
            const input = rpcContract.comments_get.input.parse(rawInput)
            return {
              comments: input.ids.flatMap((id) => {
                const found = stored.get(id)
                return found ? [found] : []
              })
            }
          },
          comment_save: (rawInput) => {
            const input = rpcContract.comment_save.input.parse(rawInput)
            savedCalls.push(input)
            const now = "2026-12-16T12:00:00.000Z"
            const next: Comment = { ...input, createdAt: stored.get(input.id)?.createdAt ?? now, updatedAt: now }
            stored.set(input.id, next)
            return next
          },
          comment_delete: (rawInput) => {
            const input = rpcContract.comment_delete.input.parse(rawInput)
            deletedIds.push(input.id)
            return { removed: stored.delete(input.id) }
          }
        }
      }
    )

    if (!capturedComposer) throw new Error("expected composer")

    // Open create card via editorStore.
    act(() => {
      editorStore.open({
        mode: "create",
        threadId: THREAD_ID,
        messageId: "msg_1",
        messageSeq: 4,
        quote: "Consider caching the parsed AST between incremental rebuilds.",
        range: null,
        composer: capturedComposer!
      })
    })

    const dialog = slot.getByRole("dialog", { name: "Add comment" })
    expect(dialog).toBeTruthy()
    const textarea = slot.getByLabelText("Comment")
    fireEvent.change(textarea, { target: { value: "Cache per file hash" } })
    fireEvent.click(slot.getByRole("button", { name: "Save" }))

    // Pill is inserted into composer immediately and saved over RPC.
    await waitFor(() => {
      expect(savedCalls).toHaveLength(1)
    })
    expect(slot.queryByRole("dialog")).toBeNull()
    expect(slot.inspection.composer.draft.mentions).toHaveLength(1)
    const insertedMention = slot.inspection.composer.draft.mentions[0]!
    if (!isCommentMention(insertedMention, "inline-response")) {
      throw new Error("expected comment mention in composer draft")
    }
    expect(insertedMention.provider).toBe(MENTION_PROVIDER)
    expect(insertedMention.label).toBe(pillLabel("Consider caching the parsed AST between incremental rebuilds."))
    expect(savedCalls[0]).toMatchObject({
      id: insertedMention.id,
      threadId: THREAD_ID,
      messageId: "msg_1",
      messageSeq: 4,
      quote: "Consider caching the parsed AST between incremental rebuilds.",
      body: "Cache per file hash"
    })

    // Broadcast comments-changed so CommentOverlay refreshes its loaded map, then open Edit mode.
    await slot.behavior.emitRealtime("comments-changed", { threadId: THREAD_ID })
    await waitFor(() => {
      expect(slot.inspection.rpcCalls.some((call) => call.method === "comments_get")).toBe(true)
    })

    act(() => {
      editorStore.open({
        mode: "edit",
        threadId: THREAD_ID,
        commentId: insertedMention.id
      })
    })

    const editDialog = await slot.findByRole("dialog", { name: "Edit comment" })
    expect(editDialog).toBeTruthy()
    const editBox = slot.getByLabelText("Comment")
    expect(editBox instanceof HTMLTextAreaElement && editBox.value).toBe("Cache per file hash")

    // Delete removes the pill from composer and calls comment_delete RPC.
    fireEvent.click(slot.getByRole("button", { name: "Delete comment" }))
    await waitFor(() => {
      expect(deletedIds).toEqual([insertedMention.id])
    })
    expect(slot.queryByRole("dialog")).toBeNull()
    expect(slot.inspection.composer.draft.mentions).toEqual([])
  })

  it("rolls back the optimistically attached composer pill if comment_save fails", async () => {
    const app = await loadPluginApp(() => import("./app"))
    const overlayReg = app.appOverlays[0]!
    const OverlayComponent = overlayReg.component

    let capturedComposer: PluginComposerApi | null = null
    function OverlayHarness() {
      capturedComposer = useComposer()
      return <OverlayComponent />
    }

    const slot = renderSlot(
      { component: OverlayHarness },
      {},
      {
        pluginId: "inline-response",
        context: { projectId: "proj_1", threadId: THREAD_ID },
        rpc: {
          comments_get: () => ({ comments: [] }),
          comment_save: () => {
            throw new Error("disk full")
          }
        }
      }
    )

    if (!capturedComposer) throw new Error("expected composer")

    act(() => {
      editorStore.open({
        mode: "create",
        threadId: THREAD_ID,
        messageId: "msg_2",
        messageSeq: 5,
        quote: "Rollback test passage",
        range: null,
        composer: capturedComposer!
      })
    })

    fireEvent.click(slot.getByRole("button", { name: "Save" }))
    await waitFor(() => {
      expect(slot.inspection.composer.draft.mentions).toEqual([])
    })
  })

  it("mounts content scripts and trims non-Respond actions from the selection menu", async () => {
    const app = await loadPluginApp(() => import("./app"))

    const menu = document.createElement("div")
    menu.setAttribute("role", "group")
    menu.setAttribute("aria-label", "Selection actions")

    const addToChatItem = document.createElement("div")
    const addToChatBtn = document.createElement("button")
    addToChatBtn.textContent = "Add to chat"
    addToChatItem.appendChild(addToChatBtn)

    const respondItem = document.createElement("div")
    const respondBtn = document.createElement("button")
    respondBtn.textContent = "Respond"
    respondItem.appendChild(respondBtn)

    menu.append(addToChatItem, respondItem)
    document.body.appendChild(menu)

    const mounted = await mountPluginContentScripts(app, { pluginId: "inline-response" })
    expect(mounted.inspection.mountedIds).toEqual(["comment-highlights", "respond-selection-shortcut", "selection-menu", "touch-menu-dock"])
    expect(addToChatItem.hasAttribute("data-inline-response-hidden")).toBe(true)
    expect(respondItem.hasAttribute("data-inline-response-respond")).toBe(true)

    await mounted.lifecycle.dispose()
    expect(addToChatItem.hasAttribute("data-inline-response-hidden")).toBe(false)
    expect(respondItem.hasAttribute("data-inline-response-respond")).toBe(false)
  })

  it("truncates long quotes cleanly for composer pill labels", () => {
    expect(pillLabel("  Short   quote  ")).toBe("Short quote")
    expect(pillLabel("A very long passage from an assistant reply that exceeds twenty eight chars")).toBe("A very long passage from a…")
  })
})
