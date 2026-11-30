# WhiteOwl community bots

TypeScript SDK for authenticating and running bots inside a WhiteOwl community.

## Install

```sh
npm install whiteowl
```

## Quick start

```ts
import { BotClient } from "whiteowl";

const bot = new BotClient(process.env.WHITEOWL_BOT_TOKEN!, {
  socketUrl: process.env.WHITEOWL_SOCKET_URL,
});

bot.on("messageCreate", (message) => {
  if (message.content === "!hello") {
    void bot.sendMessage({ chatId: message.chatId, content: "Hello!" });
  }
});

await bot.login();
await bot.joinRoom("2:general");
```

`login()` validates the token with the Communities Worker before opening the Socket.IO connection. Disabled bots and rerolled tokens are rejected.

## Configuration

```ts
new BotClient(token, {
  socketUrl: "http://localhost:1000",
  apiUrl: "https://community-workers.fullstackwithsahil.workers.dev",
  timeoutMs: 10_000,
  socketOptions: {},
});
```

Pass `socketUrl` for production deployments. The localhost default is intended for local development.

## Methods

- `await login()` — validates the token and connects.
- `await joinRoom("communityId:channel")` / `leaveRoom(...)` — manages room membership.
- `await sendMessage(...)` — persists and then broadcasts; requires `send_messages`.
- `await editMessage(...)` / `await deleteMessage(...)` — persist before broadcasting; require `manage_messages`.
- `await addReaction(...)` — persists before broadcasting; requires `send_messages`.
- `await createChannel(name)` — creates a channel; requires `manage_channels`.
- `await renameChannel(currentName, newName)` / `await updateChannelName(...)` — renames a channel and moves its stored message history; requires `manage_channels`.
- `await banMember(memberId)` / `await unbanMember(memberId)` — moderates a community member and broadcasts the live state change; requires `manage_members`.
- `hasPermission(...)` — checks a permission returned by token validation.
- `disconnect()` — closes the socket.

Actions throw when the bot is disconnected, lacks permission, or targets a room outside its assigned community.
Message actions resolve only after the Communities Worker successfully writes the change to D1.

## Events

`ready`, `messageCreate`, `messageUpdate`, `messageDelete`, `reactionAdd`, `memberBan`, `memberUnban`, `bannedMembersSync`, `disconnect`, and `error` are fully typed.

Bot tokens are reusable credentials. Store them outside source control, and reroll a token from Community Settings if it is exposed.
