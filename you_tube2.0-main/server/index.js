import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import path from "path";
import { createServer } from "http";
import { Server } from "socket.io";

import userroutes from "./routes/auth.js";
import videoroutes from "./routes/video.js";
import likeroutes from "./routes/like.js";
import watchlaterroutes from "./routes/watchlater.js";
import historyrroutes from "./routes/history.js";
import commentroutes from "./routes/comment.js";
import subscriptionroutes from "./routes/subscription.js";

const app = express();
app.set("trust proxy", 1);
const httpServer = createServer(app);

// Maximum chat attachment size: 5 MB.
const MAX_CHAT_FILE_SIZE = 5 * 1024 * 1024;

// Allowed file formats.
const ALLOWED_CHAT_FILE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/msword",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "video/mp4",
  "video/webm",
]);

const allowedOrigins = [
  "http://localhost:3000",
  process.env.CLIENT_URL,
].filter(Boolean);

const io = new Server(httpServer, {
  maxHttpBufferSize: 6 * 1024 * 1024,
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
  },
});

// Middleware
app.use(cors());
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ limit: "30mb", extended: true }));
const uploadPath = process.env.UPLOAD_DIR || path.resolve("uploads");
app.use("/uploads", express.static(uploadPath));

// Test route
app.get("/", (req, res) => {
  res.send("YouTube backend is working");
});

// API routes
app.use("/user", userroutes);
app.use("/video", videoroutes);
app.use("/like", likeroutes);
app.use("/watch", watchlaterroutes);
app.use("/history", historyrroutes);
app.use("/comment", commentroutes);
app.use("/subscription", subscriptionroutes);

// Store active meeting start times.
const meetingStartTimes = new Map();

// Store participants for each meeting.
const meetingParticipants = new Map();

// Broadcast updated participant information.
const broadcastParticipants = (roomId) => {
  const participants = meetingParticipants.get(roomId);

  if (!participants || participants.size === 0) {
    meetingParticipants.delete(roomId);
    meetingStartTimes.delete(roomId);
    return;
  }

  const participantList = Array.from(participants.values());

  // Assign a new host if the previous host has left.
  if (!participantList.some((participant) => participant.isHost)) {
    participantList[0].isHost = true;
  }

  io.to(roomId).emit("participants-list", {
    participants: participantList,
  });
};

// Socket.IO video-call functionality.
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // Join meeting room.
  socket.on("join-room", ({ roomId, participantName } = {}) => {
    if (!roomId || typeof roomId !== "string") return;

    const cleanRoomId = roomId.trim();

    if (!cleanRoomId) return;

    // Prevent duplicate room joins.
    if (socket.rooms.has(cleanRoomId)) return;

    let participants = meetingParticipants.get(cleanRoomId);

    // Create a new meeting when the first user joins.
    if (!participants || participants.size === 0) {
      participants = new Map();

      meetingParticipants.set(cleanRoomId, participants);
      meetingStartTimes.set(cleanRoomId, Date.now());
    }

    const existingUsers = Array.from(participants.keys());

    const participant = {
  id: socket.id,
  name:
    typeof participantName === "string" &&
    participantName.trim()
      ? participantName.trim().slice(0, 50)
      : "Participant",
  isHost: participants.size === 0,
  raisedHand: false,
};

    participants.set(socket.id, participant);

    socket.join(cleanRoomId);

    socket.emit("existing-users", {
      users: existingUsers,
    });

    socket.to(cleanRoomId).emit("user-joined", {
      userId: socket.id,
      participantName: participant.name,
    });

    broadcastParticipants(cleanRoomId);

    io.to(cleanRoomId).emit("meeting-started", {
      startedAt: meetingStartTimes.get(cleanRoomId),
    });

    console.log(
      `${participant.name} (${socket.id}) joined room ${cleanRoomId}`
    );
  });
  // Raise or lower hand during a meeting.
socket.on("toggle-raised-hand", ({ roomId, raisedHand } = {}) => {
  if (
    typeof roomId !== "string" ||
    typeof raisedHand !== "boolean"
  ) {
    return;
  }

  const cleanRoomId = roomId.trim();

  if (!cleanRoomId || !socket.rooms.has(cleanRoomId)) {
    return;
  }

  const participants = meetingParticipants.get(cleanRoomId);
  const participant = participants?.get(socket.id);

  if (!participant) {
    return;
  }

  participant.raisedHand = raisedHand;

  // Send updated hand status to everyone in the meeting.
  broadcastParticipants(cleanRoomId);
});
  // Relay WebRTC offers, answers and ICE candidates.
  socket.on("peer-signal", ({ target, signal } = {}) => {
    if (!target || !signal) return;

    io.to(target).emit("peer-signal", {
      sender: socket.id,
      signal,
    });
  });

  // Send text and emoji chat messages.
  socket.on("send-chat-message", ({ roomId, message } = {}) => {
    if (
      !roomId ||
      typeof roomId !== "string" ||
      typeof message !== "string"
    ) {
      return;
    }

    const cleanRoomId = roomId.trim();
    const cleanMessage = message.trim();

    if (!cleanRoomId || !cleanMessage || cleanMessage.length > 1000) {
      return;
    }

    // Verify the sender is a meeting participant.
    const participants = meetingParticipants.get(cleanRoomId);
    const participant = participants?.get(socket.id);

    if (!participant || !socket.rooms.has(cleanRoomId)) {
      return;
    }

    const chatMessage = {
      id: `${socket.id}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
      senderId: socket.id,
      senderName: participant.name,
      message: cleanMessage,
      timestamp: new Date().toISOString(),
      type: "text",
    };

    io.to(cleanRoomId).emit("receive-chat-message", chatMessage);
  });

  // Share a file with participants in the active meeting.
  socket.on("send-chat-file", (payload = {}, acknowledge) => {
    const reply =
      typeof acknowledge === "function" ? acknowledge : () => {};

    const { roomId, fileName, mimeType, fileData, fileSize } = payload;

    if (
      typeof roomId !== "string" ||
      typeof fileName !== "string" ||
      typeof mimeType !== "string" ||
      !Buffer.isBuffer(fileData)
    ) {
      reply({
        ok: false,
        error: "Invalid file attachment.",
      });
      return;
    }

    const cleanRoomId = roomId.trim();
    const cleanFileName = path.basename(fileName).trim();

    if (!cleanRoomId || !cleanFileName) {
      reply({
        ok: false,
        error: "Invalid room or file name.",
      });
      return;
    }

    // Verify the sender belongs to this meeting.
    const participants = meetingParticipants.get(cleanRoomId);
    const participant = participants?.get(socket.id);

    if (!participant || !socket.rooms.has(cleanRoomId)) {
      reply({
        ok: false,
        error: "You are not a participant in this meeting.",
      });
      return;
    }

    // Validate file size.
    if (
      !Number.isInteger(fileSize) ||
      fileSize <= 0 ||
      fileSize > MAX_CHAT_FILE_SIZE ||
      fileData.length !== fileSize
    ) {
      reply({
        ok: false,
        error: "Files must be 5 MB or smaller.",
      });
      return;
    }

    // Validate file type.
    if (!ALLOWED_CHAT_FILE_TYPES.has(mimeType)) {
      reply({
        ok: false,
        error: "This file type is not supported.",
      });
      return;
    }

    const chatFile = {
      id: `${socket.id}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
      senderId: socket.id,
      senderName: participant.name,
      fileName: cleanFileName.slice(0, 180),
      mimeType,
      fileSize,
      fileData,
      timestamp: new Date().toISOString(),
      type: "file",
    };

    io.to(cleanRoomId).emit("receive-chat-file", chatFile);

    reply({ ok: true });
  });

  // Leave meeting room.
  socket.on("leave-room", ({ roomId } = {}) => {
    if (!roomId || typeof roomId !== "string") return;

    const cleanRoomId = roomId.trim();

    if (!socket.rooms.has(cleanRoomId)) return;

    const participants = meetingParticipants.get(cleanRoomId);

    socket.to(cleanRoomId).emit("user-left", {
      userId: socket.id,
    });

    participants?.delete(socket.id);

    socket.leave(cleanRoomId);

    broadcastParticipants(cleanRoomId);

    console.log(`${socket.id} left room ${cleanRoomId}`);
  });

  // Handle unexpected participant disconnection.
  socket.on("disconnecting", () => {
    for (const roomId of socket.rooms) {
      if (roomId === socket.id) continue;

      const participants = meetingParticipants.get(roomId);

      if (!participants || !participants.has(socket.id)) continue;

      socket.to(roomId).emit("user-left", {
        userId: socket.id,
      });

      participants.delete(socket.id);

      broadcastParticipants(roomId);
    }
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

// MongoDB connection and server startup.
const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected successfully");

    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("MongoDB connection error:", error);
  });