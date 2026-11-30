import { EventEmitter } from "node:events";
import {
    io,
    type ManagerOptions,
    type Socket,
    type SocketOptions,
} from "socket.io-client";
import type {
    AddReactionInput,
    BotClientEvents,
    BotClientOptions,
    BotIdentity,
    BotPermission,
    ChannelMutationResult,
    DeleteMessageInput,
    EditMessageInput,
    MessageType,
    MemberModerationResult,
    SendMessageInput,
} from "./types";

const DEFAULT_SOCKET_URL = "http://localhost:1000";
const DEFAULT_API_URL =
    "https://community-workers.fullstackwithsahil.workers.dev";
const DEFAULT_TIMEOUT_MS = 10_000;

export class BotClient extends EventEmitter {
    private socket: Socket | null = null;
    private identity: BotIdentity | null = null;
    private readonly token: string;
    private readonly options: Required<
        Pick<BotClientOptions, "socketUrl" | "apiUrl" | "timeoutMs">
    > &
        Pick<BotClientOptions, "socketOptions">;

    constructor(botToken: string, options: BotClientOptions = {}) {
        super();
        if (!botToken.trim()) throw new TypeError("A bot token is required.");
        this.token = botToken.trim();
        this.options = {
            socketUrl: options.socketUrl ?? DEFAULT_SOCKET_URL,
            apiUrl: (options.apiUrl ?? DEFAULT_API_URL).replace(/\/$/, ""),
            timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
            socketOptions: options.socketOptions,
        };
    }

    override on<K extends keyof BotClientEvents>(
        event: K,
        listener: (...args: BotClientEvents[K]) => void,
    ): this {
        return super.on(event, listener);
    }
    override once<K extends keyof BotClientEvents>(
        event: K,
        listener: (...args: BotClientEvents[K]) => void,
    ): this {
        return super.once(event, listener);
    }
    override emit<K extends keyof BotClientEvents>(
        event: K,
        ...args: BotClientEvents[K]
    ): boolean {
        return super.emit(event, ...args);
    }

    get bot(): Readonly<BotIdentity> | null {
        return this.identity;
    }
    get connected(): boolean {
        return this.socket?.connected ?? false;
    }

    async login(): Promise<BotIdentity> {
        if (this.connected && this.identity) return this.identity;
        this.identity = await this.validateToken();
        const socketOptions = this.options.socketOptions as
            Partial<ManagerOptions & SocketOptions> | undefined;
        const socket = io(this.options.socketUrl, {
            ...socketOptions,
            autoConnect: false,
            auth: {
                ...(socketOptions?.auth as Record<string, unknown> | undefined),
                botToken: this.token,
            },
        });
        this.socket = socket;
        this.attachListeners(socket);

        return await new Promise<BotIdentity>((resolve, reject) => {
            const timeout = setTimeout(() => {
                socket.disconnect();
                reject(
                    new Error(
                        `Socket connection timed out after ${this.options.timeoutMs}ms.`,
                    ),
                );
            }, this.options.timeoutMs);
            socket.once("connect", () => {
                clearTimeout(timeout);
                const identity = this.requireIdentity();
                this.emit("ready", identity);
                resolve(identity);
            });
            socket.once("connect_error", (cause: Error) => {
                clearTimeout(timeout);
                const error = new Error(
                    `Unable to connect to the community socket: ${cause.message}`,
                    { cause },
                );
                if (this.listenerCount("error") > 0) this.emit("error", error);
                reject(error);
            });
            socket.connect();
        });
    }

    async joinRoom(chatId: string): Promise<this> {
        this.requirePermission("read_messages");
        this.assertCommunityRoom(chatId);
        await this.emitWithAck("joinRoom", {
            chat: chatId,
            isBot: true,
        });
        return this;
    }

    leaveRoom(chatId: string): this {
        this.assertCommunityRoom(chatId);
        this.requireSocket().emit("leaveRoom", chatId);
        return this;
    }

    async sendMessage(input: SendMessageInput): Promise<MessageType> {
        this.requirePermission("send_messages");
        this.assertCommunityRoom(input.chatId);
        if (!input.content.trim())
            throw new TypeError("Message content cannot be empty.");
        const message = {
            chatId: input.chatId,
            profile: input.profile ?? "",
            content: input.content,
            type: input.type ?? "text",
            replyTo: input.replyTo ?? null,
            tier: input.tier ?? "basic",
            fileName: input.fileName,
            size: input.size,
        };
        return await this.emitWithAck<MessageType>("sendMessage", message);
    }

    async editMessage(input: EditMessageInput): Promise<this> {
        this.requirePermission("manage_messages");
        this.assertCommunityRoom(input.chatId);
        if (!input.content.trim())
            throw new TypeError("Message content cannot be empty.");
        await this.emitWithAck<MessageType>("editMessage", input);
        return this;
    }

    async deleteMessage(input: DeleteMessageInput): Promise<this> {
        this.requirePermission("manage_messages");
        this.assertCommunityRoom(input.chatId);
        await this.emitWithAck<MessageType>("deleteMessage", input);
        return this;
    }

    async addReaction(input: AddReactionInput): Promise<this> {
        this.requirePermission("send_messages");
        this.assertCommunityRoom(input.chatId);
        if (!input.emoji.trim())
            throw new TypeError("Reaction emoji cannot be empty.");
        await this.emitWithAck("addReaction", input);
        return this;
    }

    async createChannel(name: string): Promise<ChannelMutationResult> {
        this.requirePermission("manage_channels");
        if (!name.trim()) throw new TypeError("A channel name is required.");
        return await this.botRequest<ChannelMutationResult>("/bots/community/channels", {
            method: "POST",
            body: JSON.stringify({ name }),
        });
    }

    async renameChannel(currentName: string, newName: string): Promise<ChannelMutationResult> {
        this.requirePermission("manage_channels");
        if (!currentName.trim() || !newName.trim()) throw new TypeError("Current and new channel names are required.");
        return await this.botRequest<ChannelMutationResult>("/bots/community/channels", {
            method: "PATCH",
            body: JSON.stringify({ currentName, newName }),
        });
    }

    async updateChannelName(currentName: string, newName: string): Promise<ChannelMutationResult> {
        return await this.renameChannel(currentName, newName);
    }

    async banMember(memberId: string): Promise<MemberModerationResult> {
        this.requirePermission("manage_members");
        if (!memberId.trim()) throw new TypeError("A member ID is required.");
        return await this.emitWithAck<MemberModerationResult>("banMember", { memberId });
    }

    async unbanMember(memberId: string): Promise<MemberModerationResult> {
        this.requirePermission("manage_members");
        if (!memberId.trim()) throw new TypeError("A member ID is required.");
        return await this.emitWithAck<MemberModerationResult>("unbanMember", { memberId });
    }

    hasPermission(permission: BotPermission): boolean {
        return this.identity?.permissions.includes(permission) ?? false;
    }
    disconnect(): void {
        this.socket?.disconnect();
        this.socket = null;
    }

    private async validateToken(): Promise<BotIdentity> {
        const controller = new AbortController();
        const timeout = setTimeout(
            () => controller.abort(),
            this.options.timeoutMs,
        );
        try {
            const response = await fetch(
                `${this.options.apiUrl}/public/bots/validate`,
                {
                    method: "POST",
                    headers: { Authorization: `Bearer ${this.token}` },
                    signal: controller.signal,
                },
            );
            const result = (await response.json()) as {
                success?: boolean;
                message?: string;
                data?: BotIdentity;
            };
            if (!response.ok || !result.success || !result.data)
                throw new Error(
                    result.message ??
                        `Bot validation failed with status ${response.status}.`,
                );
            return result.data;
        } catch (error) {
            if (error instanceof Error && error.name === "AbortError")
                throw new Error(
                    `Bot validation timed out after ${this.options.timeoutMs}ms.`,
                    { cause: error },
                );
            throw error;
        } finally {
            clearTimeout(timeout);
        }
    }

    private async botRequest<T>(path: string, init: RequestInit): Promise<T> {
        this.requireIdentity();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);
        try {
            const response = await fetch(`${this.options.apiUrl}${path}`, {
                ...init,
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${this.token}`,
                    ...init.headers,
                },
                signal: controller.signal,
            });
            const result = await response.json() as { success?: boolean; message?: string; data?: T };
            if (!response.ok || !result.success || result.data === undefined) {
                throw new Error(result.message ?? `Bot request failed with status ${response.status}.`);
            }
            return result.data;
        } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
                throw new Error(`Bot request timed out after ${this.options.timeoutMs}ms.`, { cause: error });
            }
            throw error;
        } finally {
            clearTimeout(timeout);
        }
    }

    private attachListeners(socket: Socket): void {
        socket.on("receiveMessage", (message: MessageType) =>
            this.emit("messageCreate", message),
        );
        socket.on("receiveEditMessage", (message: MessageType) =>
            this.emit("messageUpdate", message),
        );
        socket.on("receiveDeleteMessage", (messageId: string) =>
            this.emit("messageDelete", messageId),
        );
        socket.on(
            "sendReaction",
            (reaction: AddReactionInput & Record<string, unknown>) =>
                this.emit("reactionAdd", reaction),
        );
        socket.on("sendban", (memberId: string) => this.emit("memberBan", memberId));
        socket.on("sendunban", (memberId: string) => this.emit("memberUnban", memberId));
        socket.on("bannedMembersSync", (memberIds: string[]) =>
            this.emit("bannedMembersSync", memberIds),
        );
        socket.on("disconnect", (reason: string) =>
            this.emit("disconnect", reason),
        );
    }

    private requireSocket(): Socket {
        if (!this.socket?.connected)
            throw new Error(
                "The bot is not connected. Call and await login() first.",
            );
        return this.socket;
    }
    private async emitWithAck<T>(event: string, payload: unknown): Promise<T> {
        const socket = this.requireSocket();
        const result = (await socket.timeout(this.options.timeoutMs).emitWithAck(event, payload)) as {
            success?: boolean;
            message?: string;
            data?: T;
        };
        if (!result?.success) throw new Error(result?.message ?? `The '${event}' action failed.`);
        return result.data as T;
    }
    private requireIdentity(): BotIdentity {
        if (!this.identity)
            throw new Error(
                "The bot is not authenticated. Call and await login() first.",
            );
        return this.identity;
    }
    private requirePermission(permission: BotPermission): void {
        if (!this.hasPermission(permission))
            throw new Error(
                `The bot does not have the '${permission}' permission.`,
            );
    }
    private assertCommunityRoom(chatId: string): void {
        if (!chatId.trim()) throw new TypeError("A chat ID is required.");
        const community = this.requireIdentity().community;
        if (!chatId.startsWith(`${community}:`))
            throw new Error(
                `Room '${chatId}' does not belong to the bot's community.`,
            );
    }
}

export type {
    AddReactionInput,
    BotClientEvents,
    BotClientOptions,
    BotIdentity,
    BotPermission,
    ChannelMutationResult,
    CommunityState,
    DeleteMessageInput,
    EditMessageInput,
    MessageReply,
    MessageType,
    MemberModerationResult,
    Reaction,
    SendMessageInput,
} from "./types";
export { BOT_PERMISSIONS } from "./types";
