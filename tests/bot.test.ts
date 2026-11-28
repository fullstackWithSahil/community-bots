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
    permissions: ["read_messages", "send_messages", "manage_messages"] as const,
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
        bot.joinRoom("2:general");
        expect(mocks.socket.emit).toHaveBeenCalledWith("joinRoom", { chat: "2:general", isBot: true, botToken: "bot_token" });
    });

    test("builds and sends a bot message", async () => {
        const bot = new BotClient("bot_token");
        await bot.login();
        const message = bot.sendMessage({ chatId: "2:general", content: "Hello" });
        expect(message).toMatchObject({ sender: "bot-id", name: "Helper", community: "2", content: "Hello" });
        expect(mocks.socket.emit).toHaveBeenCalledWith("sendMessage", message);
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
        expect(() => bot.joinRoom("3:general")).toThrow("does not belong to the bot's community");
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
