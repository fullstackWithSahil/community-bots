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
    bot.sendMessage({ chatId: message.chatId, content: "Hello!" });
  }
});

await bot.login();
bot.joinRoom("2:general");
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
- `joinRoom("communityId:channel")` / `leaveRoom(...)` — manages room membership.
- `sendMessage(...)` — requires `send_messages`.
- `editMessage(...)` / `deleteMessage(...)` — require `manage_messages`.
- `addReaction(...)` — requires `send_messages`.
- `hasPermission(...)` — checks a permission returned by token validation.
- `disconnect()` — closes the socket.

Actions throw when the bot is disconnected, lacks permission, or targets a room outside its assigned community.

## Events

`ready`, `messageCreate`, `messageUpdate`, `messageDelete`, `reactionAdd`, `disconnect`, and `error` are fully typed.

Bot tokens are reusable credentials. Store them outside source control, and reroll a token from Community Settings if it is exposed.
