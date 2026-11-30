import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
    const socket = {
        connected: false,
        on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
            listeners.set(event, [...(listeners.get(event) ?? []), listener]);
            return socket;
        }),
        once: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
            listeners.set(event, [...(listeners.get(event) ?? []), listener]);
            return socket;
        }),
        emit: vi.fn(),
        timeout: vi.fn(() => socket),
        emitWithAck: vi.fn(async (event: string, payload: Record<string, unknown>) => ({
            success: true,
            message: undefined as string | undefined,
            data: event === "sendMessage"
                ? { id: "saved-id", community: "2", sender: "bot-id", name: "Helper", createdAt: "2026-11-29T00:00:00.000Z", reactions: [], ...payload }
                : event === "banMember" || event === "unbanMember"
                  ? { ...payload, banned: event === "banMember", community: { id: 2 } }
                  : payload,
        })),
        connect: vi.fn(() => {
            socket.connected = true;
            for (const listener of listeners.get("connect") ?? []) listener();
            return socket;
        }),
        disconnect: vi.fn(() => { socket.connected = false; }),
    };
    return { io: vi.fn(() => socket), listeners, socket };
});

vi.mock("socket.io-client", () => ({ io: mocks.io }));

import { BotClient } from "../src";

const identity = {
    id: "bot-id", name: "Helper", community: "2", organization: "org-id",
    permissions: ["read_messages", "send_messages", "manage_messages", "manage_members", "manage_channels"] as const,
};

describe("BotClient", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.listeners.clear();
        mocks.socket.connected = false;
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
            success: true, valid: true, data: identity,
        }), { status: 200, headers: { "Content-Type": "application/json" } })));
    });

    test("validates the token and connects", async () => {
        const bot = new BotClient("bot_token", { socketUrl: "https://socket.example.com", apiUrl: "https://api.example.com" });
        await expect(bot.login()).resolves.toEqual(identity);
        expect(fetch).toHaveBeenCalledWith("https://api.example.com/public/bots/validate", expect.objectContaining({
            method: "POST", headers: { Authorization: "Bearer bot_token" },
        }));
        expect(mocks.io).toHaveBeenCalledWith("https://socket.example.com", expect.objectContaining({ autoConnect: false }));
        expect(bot.connected).toBe(true);
    });

    test("joins the bot community with the token", async () => {
        const bot = new BotClient("bot_token");
        await bot.login();
        await bot.joinRoom("2:general");
        expect(mocks.socket.emitWithAck).toHaveBeenCalledWith("joinRoom", { chat: "2:general", isBot: true });
    });

    test("returns the message saved by the server", async () => {
        const bot = new BotClient("bot_token");
        await bot.login();
        const message = await bot.sendMessage({ chatId: "2:general", content: "Hello" });
        expect(message).toMatchObject({ id: "saved-id", content: "Hello", sender: "bot-id" });
        expect(mocks.socket.emitWithAck).toHaveBeenCalledWith("sendMessage", expect.objectContaining({ chatId: "2:general", content: "Hello" }));
    });

    test("surfaces database failures instead of broadcasting success", async () => {
        const bot = new BotClient("bot_token");
        await bot.login();
        mocks.socket.emitWithAck.mockResolvedValueOnce({ success: false, message: "Database write failed", data: {} });
        await expect(bot.sendMessage({ chatId: "2:general", content: "Hello" })).rejects.toThrow("Database write failed");
    });

    test("creates and renames channels through the authenticated API", async () => {
        const bot = new BotClient("bot_token", { apiUrl: "https://api.example.com" });
        await bot.login();
        vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
            success: true,
            data: { channel: "announcements", community: { id: 2, chats: ["general", "announcements"] } },
        }), { status: 201, headers: { "Content-Type": "application/json" } }));
        await expect(bot.createChannel("announcements")).resolves.toMatchObject({ channel: "announcements" });
        expect(fetch).toHaveBeenLastCalledWith("https://api.example.com/bots/community/channels", expect.objectContaining({
            method: "POST",
            body: JSON.stringify({ name: "announcements" }),
        }));

        vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
            success: true,
            data: { previousName: "announcements", channel: "news", community: { id: 2, chats: ["general", "news"] } },
        }), { status: 200, headers: { "Content-Type": "application/json" } }));
        await expect(bot.updateChannelName("announcements", "news")).resolves.toMatchObject({ channel: "news" });
    });

    test("bans and unbans members through the authenticated API", async () => {
        const bot = new BotClient("bot_token", { apiUrl: "https://api.example.com" });
        await bot.login();
        for (const banned of [true, false]) {
            const result = banned ? await bot.banMember("user-1") : await bot.unbanMember("user-1");
            expect(result).toMatchObject({ memberId: "user-1", banned });
        }
        expect(mocks.socket.emitWithAck).toHaveBeenCalledWith("banMember", { memberId: "user-1" });
        expect(mocks.socket.emitWithAck).toHaveBeenCalledWith("unbanMember", { memberId: "user-1" });
    });

    test("forwards received socket messages as typed events", async () => {
        const bot = new BotClient("bot_token");
        await bot.login();
        const listener = vi.fn();
        bot.on("messageCreate", listener);
        const message = { id: "message-id" };
        for (const callback of mocks.listeners.get("receiveMessage") ?? []) callback(message);
        expect(listener).toHaveBeenCalledWith(message);
    });

    test("rejects rooms from another community", async () => {
        const bot = new BotClient("bot_token");
        await bot.login();
        await expect(bot.joinRoom("3:general")).rejects.toThrow("does not belong to the bot's community");
    });

    test("rejects invalid tokens", async () => {
        vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ message: "Invalid bot token" }), {
            status: 401, headers: { "Content-Type": "application/json" },
        }));
        const bot = new BotClient("bad-token");
        await expect(bot.login()).rejects.toThrow("Invalid bot token");
        expect(mocks.io).not.toHaveBeenCalled();
    });
});
