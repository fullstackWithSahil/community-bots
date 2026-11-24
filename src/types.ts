export type MessageType = {
    id: string;
    sender: string; // Clerk user ID
    name: string; // Display name of the sender
    profile: string; // URL or initials
    content: string;
    createdAt: string;
    type: "text" | "image" | "file";
    reply: null;
    tier: "basic" | "premium" | "vip";
    reactions?: {
        emoji: string;
        reactedBy: string[];
    }[];
};