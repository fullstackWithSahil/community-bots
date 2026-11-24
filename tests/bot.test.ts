import { BotClient } from "../src";
import { describe, test,expect } from "vitest";

describe("testing bots", () => {
  const bot = new BotClient();
  test("make sure messages are received", () => {
    bot.on("ready", () => {
      bot.login();
      bot.joinRoom("1:general");

      const messageToSend = {
        name: "bot", // Display name of the sender
        profile: "B", // URL or initials
        createdAt: new Date(Date.now()).toDateString(),
        type: "text",
        reply: null,
        tier: "basic",
        content: "hi",
        id: "dsakhj",
        sender: "bot",
      } as const;
      bot.sendMessage(messageToSend);
      bot.on("receiveMessage", (message) => {
        expect(message).toBe(messageToSend)
      });
    });
  });
});
