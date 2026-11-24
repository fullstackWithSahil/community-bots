import { io, Socket } from "socket.io-client";
import { EventEmitter } from "node:events";
import { MessageType } from "./types";

export class BotClient extends EventEmitter {
  private socket: Socket | null = null;
  
  login() {
    this.socket = io("http://localhost:1000");

    this.socket.on("connect", () => {
      console.log("Connected to server");

      this.emit("ready");
    });

    this.socket.on("receiveMessage", (message) => {
      console.log(message)
      this.emit("messageCreate", message);
    });

    this.socket.on("receiveEditMessage", (message) => {
      console.log(message)
      this.emit("messageUpdate", message);
    });

    this.socket.on("receiveDeleteMessage", (messageId) => {
      console.log(messageId)
      this.emit("messageDelete", messageId);
    });

    this.socket.on("sendReaction", (reaction) => {
      console.log(reaction)
      this.emit("reactionAdd", reaction);
    });

    this.socket.on("connect_error", (error) => {
      console.error("Connection error:", error.message);
    });

    this.socket.on("disconnect", (reason) => {
      this.emit("disconnect", reason);
    });
  }

  joinRoom(chatId: string) {
    if (!this.socket) return;
    this.socket.emit("joinRoom",chatId);
    console.log("room joinde")
  }

  sendMessage(message:MessageType) {
    if (!this.socket) return;
    this.socket.emit("sendMessage", message);
  }

  disconnect() {
    this.socket?.disconnect();
  }
}