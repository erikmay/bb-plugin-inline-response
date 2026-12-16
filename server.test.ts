import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it } from "vitest"
import { createFakePluginHost, experimental_scanPublicSdkOnly } from "@get-bb/plugin-sdk/testing"
import { MENTION_PROVIDER, rpcContract } from "./contract"
import plugin, { formatContext } from "./server"

const packageRoot = path.dirname(fileURLToPath(import.meta.url))

describe("inline-response backend", () => {
  const disposers: Array<() => Promise<void>> = []

  afterEach(async () => {
    while (disposers.length > 0) {
      await disposers.pop()!()
    }
  })

  async function setup() {
    const { bb, harness } = createFakePluginHost({ pluginId: "inline-response" })
    await plugin(bb)
    disposers.push(() => harness.lifecycle.dispose())
    return { bb, harness }
  }

  it("formats agent context with normalized quotes and optional body", () => {
    const withBody = formatContext({
      id: "c_1",
      threadId: "thr_1",
      messageId: "msg_1",
      quote: "First line\r\nSecond line",
      body: "  Please split this function.  ",
      createdAt: "2026-12-16T00:00:00.000Z",
      updatedAt: "2026-12-16T00:00:00.000Z"
    })
    expect(withBody).toBe(
      [
        "The user attached this passage from the conversation to their message:",
        "> First line\n> Second line",
        "Their comment on it: Please split this function."
      ].join("\n\n")
    )

    const withoutBody = formatContext({
      id: "c_2",
      threadId: "thr_1",
      messageId: "msg_1",
      quote: "Just this passage",
      body: "   ",
      createdAt: "2026-12-16T00:00:00.000Z",
      updatedAt: "2026-12-16T00:00:00.000Z"
    })
    expect(withoutBody).toContain("(No separate comment: read it together with the message text.)")
  })

  it("saves, updates, fetches, and deletes comments while publishing realtime events", async () => {
    const { harness } = await setup()

    expect(harness.inspection.registrations.rpcMethods.toSorted()).toEqual(["comment_delete", "comment_save", "comments_get"])

    const created = rpcContract.comment_save.output.parse(
      await harness.behavior.callRpc("comment_save", {
        id: "cmt_1",
        threadId: "thr_1",
        messageId: "msg_1",
        messageSeq: 12,
        quote: "Use a streaming parser",
        body: "Prefer zero-copy here"
      })
    )
    expect(created.id).toBe("cmt_1")
    expect(created.messageSeq).toBe(12)
    expect(created.createdAt).toBe(created.updatedAt)
    expect(harness.inspection.realtimeSignals).toContainEqual({
      channel: "comments-changed",
      payload: { threadId: "thr_1" }
    })

    // Updating preserves createdAt while updating body.
    const updated = rpcContract.comment_save.output.parse(
      await harness.behavior.callRpc("comment_save", {
        id: "cmt_1",
        threadId: "thr_1",
        messageId: "msg_1",
        messageSeq: 12,
        quote: "Use a streaming parser",
        body: "Actually keep it simple"
      })
    )
    expect(updated.createdAt).toBe(created.createdAt)
    expect(updated.body).toBe("Actually keep it simple")

    // Fetching ignores unknown IDs and returns stored ones.
    const fetched = rpcContract.comments_get.output.parse(await harness.behavior.callRpc("comments_get", { ids: ["cmt_1", "cmt_missing"] }))
    expect(fetched.comments).toEqual([updated])

    // Deleting removes the comment and broadcasts; deleting again returns removed: false.
    const signalCountBeforeDelete = harness.inspection.realtimeSignals.length
    expect(await harness.behavior.callRpc("comment_delete", { id: "cmt_1" })).toEqual({ removed: true })
    expect(harness.inspection.realtimeSignals.length).toBe(signalCountBeforeDelete + 1)

    expect(await harness.behavior.callRpc("comment_delete", { id: "cmt_1" })).toEqual({ removed: false })
    expect(harness.inspection.realtimeSignals.length).toBe(signalCountBeforeDelete + 1)

    const afterDelete = rpcContract.comments_get.output.parse(await harness.behavior.callRpc("comments_get", { ids: ["cmt_1"] }))
    expect(afterDelete.comments).toEqual([])
  })

  it("registers the comment mention provider and resolves stored comments into agent context", async () => {
    const { harness } = await setup()

    expect(harness.inspection.registrations.mentionProviders).toHaveLength(1)
    const provider = harness.inspection.registrations.mentionProviders[0]!
    expect(provider.id).toBe(MENTION_PROVIDER)
    expect(provider.label).toBe("Comments")
    expect(
      await provider.search({
        query: "anything",
        trigger: "@",
        projectId: "proj_1",
        threadId: "thr_1",
        experimental_signal: new AbortController().signal
      })
    ).toEqual([])

    await harness.behavior.callRpc("comment_save", {
      id: "cmt_resolve",
      threadId: "thr_1",
      messageId: "msg_2",
      quote: "Retry with exponential backoff",
      body: "Cap at 30 seconds"
    })

    const resolved = await provider.resolve("cmt_resolve")
    expect(resolved).toEqual({
      context: [
        "The user attached this passage from the conversation to their message:",
        "> Retry with exponential backoff",
        "Their comment on it: Cap at 30 seconds"
      ].join("\n\n")
    })

    await expect(provider.resolve("cmt_gone")).rejects.toThrow("This comment no longer exists. Remove its pill and add it again.")
  })

  it("collects expired and corrupt comments on startup while keeping recent ones", async () => {
    const { bb, harness } = await setup()

    const expiredDate = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString()
    const freshDate = new Date().toISOString()

    await bb.storage.kv.set("comment:cmt_old", {
      id: "cmt_old",
      threadId: "thr_1",
      messageId: "msg_1",
      quote: "Expired passage",
      body: "Old note",
      createdAt: expiredDate,
      updatedAt: expiredDate
    })
    await bb.storage.kv.set("comment:cmt_bad", { broken: true })
    await bb.storage.kv.set("comment:cmt_fresh", {
      id: "cmt_fresh",
      threadId: "thr_1",
      messageId: "msg_2",
      quote: "Recent passage",
      body: "Fresh note",
      createdAt: freshDate,
      updatedAt: freshDate
    })

    const reloaded = await harness.lifecycle.reload(plugin)
    disposers.push(() => reloaded.harness.lifecycle.dispose())
    // Allow startup fire-and-forget collectGarbage() microtasks to finish.
    await new Promise((resolve) => setTimeout(resolve, 20))

    const listed = rpcContract.comments_get.output.parse(
      await reloaded.harness.behavior.callRpc("comments_get", {
        ids: ["cmt_old", "cmt_bad", "cmt_fresh"]
      })
    )
    expect(listed.comments.map((c) => c.id)).toEqual(["cmt_fresh"])
  })

  it("imports only public SDK surfaces", () => {
    const scan = experimental_scanPublicSdkOnly(packageRoot, {
      allow: [
        /^vite-plus$/,
        /^vitest(\/|$)/,
        /^@testing-library\//,
        /^react$/,
        /^react-dom$/,
        /^sonner$/,
        /^clsx$/,
        /^tailwind-merge$/,
        /^class-variance-authority$/,
        /^vaul$/,
        /^@radix-ui\//,
        /^@\//
      ]
    })
    expect(scan.violations).toEqual([])
    expect(scan.privateDependencies).toEqual([])
  })
})
