export const BOT_PERMISSIONS = [
    "read_messages", "send_messages", "manage_messages", "manage_members", "manage_channels",
] as const;

export type BotPermission = (typeof BOT_PERMISSIONS)[number];
export type BotIdentity = { id: string; name: string; community: string; organization: string; permissions: BotPermission[] };
export type BotClientOptions = {
    socketUrl?: string;
    apiUrl?: string;
    timeoutMs?: number;
    socketOptions?: Record<string, unknown>;
};
export type MessageKind = "text" | "image" | "file";
export type MembershipTier = "basic" | "premium" | "vip";
export type MessageReply = { id: string; sender: string; name: string; profile: string; content: string; createdAt: string; type: MessageKind } | null;
export type Reaction = { emoji: string; reactedBy: string[] };
export type MessageType = {
    id: string; chatId: string; community: string; sender: string; name: string;
    profile: string; content: string; createdAt: string; type: MessageKind;
    reply: MessageReply; replyTo?: string | null; tier: MembershipTier;
    reactions: Reaction[]; fileName?: string | null; size?: number | null;
};
export type SendMessageInput = {
    chatId: string; content: string; profile?: string; type?: MessageKind;
    reply?: MessageReply; replyTo?: string | null; tier?: MembershipTier;
    fileName?: string | null; size?: number | null;
};
export type EditMessageInput = { id: string; chatId: string; content: string };
export type DeleteMessageInput = { id: string; chatId: string };
export type AddReactionInput = { messageId: string; chatId: string; emoji: string };
export type CommunityState = {
    id: number;
    name: string | null;
    chats: string[] | null;
    members: string[] | null;
    bannedMembers: string[] | null;
    adminMembers: string[] | null;
    [key: string]: unknown;
};
export type ChannelMutationResult = {
    channel: string;
    previousName?: string;
    community: CommunityState;
};
export type MemberModerationResult = {
    memberId: string;
    banned: boolean;
    community: CommunityState;
};
export type BotClientEvents = {
    ready: [identity: BotIdentity];
    messageCreate: [message: MessageType];
    messageUpdate: [message: MessageType];
    messageDelete: [messageId: string];
    reactionAdd: [reaction: AddReactionInput & Record<string, unknown>];
    memberBan: [memberId: string];
    memberUnban: [memberId: string];
    bannedMembersSync: [memberIds: string[]];
    disconnect: [reason: string];
    error: [error: Error];
};
