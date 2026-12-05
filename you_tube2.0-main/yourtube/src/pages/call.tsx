
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import Peer from "simple-peer";
import {
  socket,
  connectSocket,
  disconnectSocket,
} from "@/video-call/socket";
import { createPeer } from "@/video-call/peer";
import { useUser } from "@/lib/AuthContext";

type RemoteVideo = {
  peerId: string;
  stream: MediaStream;
};

type Participant = {
  id: string;
  name: string;
  isHost: boolean;
  raisedHand: boolean;
};

type ChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  message: string;
  timestamp: string;
};

type ChatFileMessage = {
  id: string;
  senderId: string;
  senderName: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileData:
    | Uint8Array
    | ArrayBuffer
    | { type: "Buffer"; data: number[] };
  timestamp: string;
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACTIVE_MEETING_KEY = "yourtube_active_meeting";

const ALLOWED_FILE_TYPES = [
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
  "audio/mp4",
  "video/mp4",
];

const inputClass =
  "w-full bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border-2 border-gray-300 dark:border-gray-700 p-4 rounded-lg outline-none focus:border-blue-500 placeholder:text-gray-400 dark:placeholder:text-gray-500";

export default function CallPage() {
  const { user } = useUser();
  const router = useRouter();

  const [roomId, setRoomId] = useState("");
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Ready to join");
  const [remoteVideos, setRemoteVideos] = useState<RemoteVideo[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [duration, setDuration] = useState(0);
  const [meetingStartedAt, setMeetingStartedAt] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatFiles, setChatFiles] = useState<ChatFileMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [fileError, setFileError] = useState("");

  const localVideo = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, Peer.Instance>>(new Map());
  const roomRef = useRef("");
  const pendingEnterRoomRef = useRef<(() => void) | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileUrlsRef = useRef<string[]>([]);
  const autoRejoinAttemptedRef = useRef(false);

  // Read room ID from invitation link.
  useEffect(() => {
    if (!router.isReady) return;

    const roomParam = router.query.room;

    if (typeof roomParam === "string" && roomParam.trim()) {
      setRoomId(roomParam.trim());
      setStatus("Meeting invitation found. Join when ready.");
    }
  }, [router.isReady, router.query.room]);

  // Create one peer connection for each participant.
  const addPeer = useCallback(
    (userId: string, initiator: boolean, stream: MediaStream) => {
      if (peersRef.current.has(userId)) {
        return peersRef.current.get(userId);
      }

      const peer = createPeer(
        initiator,
        stream,
        (signal) => {
          socket.emit("peer-signal", {
            target: userId,
            signal,
          });
        },
        (remoteStream) => {
          setRemoteVideos((previous) => {
            const filtered = previous.filter(
              (item) => item.peerId !== userId
            );

            return [...filtered, { peerId: userId, stream: remoteStream }];
          });

          setStatus("Connected to meeting");
        },
        () => {
          peersRef.current.delete(userId);

          setRemoteVideos((previous) =>
            previous.filter((item) => item.peerId !== userId)
          );
        },
        (err) => {
          console.error("Peer connection error:", err);
          setError("A participant connection failed.");
        }
      );

      peersRef.current.set(userId, peer);
      return peer;
    },
    []
  );

  // Handle participants already inside the meeting.
  const handleExistingUsers = useCallback(
    ({ users }: { users: string[] }) => {
      const stream = streamRef.current;
      if (!stream) return;

      users.forEach((userId) => {
        addPeer(userId, true, stream);
      });

      setStatus(
        users.length > 0
          ? "Connecting to participants..."
          : "Waiting for participants..."
      );
    },
    [addPeer]
  );

  // Handle incoming WebRTC signals.
  const handlePeerSignal = useCallback(
    ({
      sender,
      signal,
    }: {
      sender: string;
      signal: Peer.SignalData;
    }) => {
      const stream = streamRef.current;
      if (!stream) return;

      let peer = peersRef.current.get(sender);

      if (!peer) {
        peer = addPeer(sender, false, stream);
      }

      if (peer) {
        try {
          peer.signal(signal);
        } catch (err) {
          console.error("Signal handling error:", err);
        }
      }
    },
    [addPeer]
  );

  // Update participant list, including raised-hand status.
  const handleParticipantsList = useCallback(
    ({ participants }: { participants: Participant[] }) => {
      setParticipants(
        participants.map((participant) => ({
          ...participant,
          raisedHand: participant.raisedHand ?? false,
        }))
      );
    },
    []
  );

  // Handle participants leaving.
  const handleUserLeft = useCallback(
    ({ userId }: { userId: string }) => {
      const peer = peersRef.current.get(userId);

      if (peer) {
        peer.destroy();
        peersRef.current.delete(userId);
      }

      setRemoteVideos((previous) =>
        previous.filter((item) => item.peerId !== userId)
      );

      setStatus("A participant left the meeting.");
    },
    []
  );

  // Receive shared meeting start time.
  const handleMeetingStarted = useCallback(
    ({ startedAt }: { startedAt: number }) => {
      setMeetingStartedAt(startedAt);
      setDuration(
        Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
      );
      setStatus("Meeting in progress");
    },
    []
  );

  // Receive text messages.
  const handleReceiveChatMessage = useCallback((message: ChatMessage) => {
    setChatMessages((previous) => [...previous, message]);
  }, []);

  // Receive files.
  const handleReceiveChatFile = useCallback((file: ChatFileMessage) => {
    setChatFiles((previous) => [...previous, file]);
  }, []);

  // Remove registered Socket.IO listeners.
  const removeSocketListeners = useCallback(() => {
    socket.off("existing-users", handleExistingUsers);
    socket.off("peer-signal", handlePeerSignal);
    socket.off("user-left", handleUserLeft);
    socket.off("meeting-started", handleMeetingStarted);
    socket.off("participants-list", handleParticipantsList);
    socket.off("receive-chat-message", handleReceiveChatMessage);
    socket.off("receive-chat-file", handleReceiveChatFile);

    if (pendingEnterRoomRef.current) {
      socket.off("connect", pendingEnterRoomRef.current);
      pendingEnterRoomRef.current = null;
    }
  }, [
    handleExistingUsers,
    handlePeerSignal,
    handleUserLeft,
    handleMeetingStarted,
    handleParticipantsList,
    handleReceiveChatMessage,
    handleReceiveChatFile,
  ]);

  // Stop screen sharing and restore camera.
  const stopScreenSharing = useCallback(() => {
    const screenStream = screenStreamRef.current;
    const originalStream = streamRef.current;

    if (!screenStream || !originalStream) return;

    const screenTrack = screenStream.getVideoTracks()[0];
    const cameraTrack = originalStream.getVideoTracks()[0];

    if (screenTrack && cameraTrack) {
      peersRef.current.forEach((peer) => {
        try {
          peer.replaceTrack(screenTrack, cameraTrack, originalStream);
        } catch (err) {
          console.error("Camera restoration error:", err);
        }
      });
    }

    if (screenTrack) {
      screenTrack.onended = null;
    }

    screenStream.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;

    if (localVideo.current) {
      localVideo.current.srcObject = originalStream;
      localVideo.current.play().catch(console.error);
    }

    setIsScreenSharing(false);
    setStatus("Meeting in progress");
  }, []);

  // Start screen sharing.
  const startScreenSharing = async () => {
    if (!streamRef.current) {
      setError("Please join the meeting first.");
      return;
    }

    if (peersRef.current.size === 0) {
      setError("Wait for another participant to join before sharing your screen.");
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError("Screen sharing is not supported by this browser.");
      return;
    }

    try {
      setError("");

      const screenStream =
        await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });

      const screenTrack = screenStream.getVideoTracks()[0];
      const cameraTrack = streamRef.current.getVideoTracks()[0];

      if (!screenTrack || !cameraTrack) {
        screenStream.getTracks().forEach((track) => track.stop());
        setError("Unable to access screen or camera video.");
        return;
      }

      screenStreamRef.current = screenStream;

      peersRef.current.forEach((peer) => {
        peer.replaceTrack(cameraTrack, screenTrack, streamRef.current!);
      });

      if (localVideo.current) {
        localVideo.current.srcObject = screenStream;
        localVideo.current.play().catch(console.error);
      }

      setIsScreenSharing(true);
      setStatus("You are sharing your screen.");

      screenTrack.onended = () => {
        stopScreenSharing();
      };
    } catch (err) {
      console.error("Screen sharing error:", err);
      setError("Screen sharing was cancelled or could not start.");
    }
  };

  const toggleScreenSharing = () => {
    if (isScreenSharing) {
      stopScreenSharing();
    } else {
      startScreenSharing();
    }
  };

  // Current participant.
  const currentParticipant = participants.find(
    (participant) => participant.id === socket.id
  );

  // Raise or lower your hand.
  const toggleRaisedHand = () => {
    if (!roomRef.current || !socket.connected || !currentParticipant) return;

    socket.emit("toggle-raised-hand", {
      roomId: roomRef.current,
      raisedHand: !currentParticipant.raisedHand,
    });
  };

  // Leave meeting and release resources.
  const leaveCall = useCallback(() => {
    sessionStorage.removeItem(ACTIVE_MEETING_KEY);

    if (roomRef.current && socket.connected) {
      socket.emit("leave-room", {
        roomId: roomRef.current,
      });
    }

    removeSocketListeners();

    const screenStream = screenStreamRef.current;

    if (screenStream) {
      screenStream.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
    }

    screenStreamRef.current = null;
    setIsScreenSharing(false);

    peersRef.current.forEach((peer) => peer.destroy());
    peersRef.current.clear();

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (localVideo.current) {
      localVideo.current.srcObject = null;
    }

    fileUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    fileUrlsRef.current = [];

    setRemoteVideos([]);
    setParticipants([]);
    setChatMessages([]);
    setChatFiles([]);
    setChatInput("");
    setFileError("");
    setJoined(false);
    setJoining(false);
    setMicOn(true);
    setCameraOn(true);
    setDuration(0);
    setMeetingStartedAt(null);
    setStatus("You left the meeting.");
    setError("");

    roomRef.current = "";
    disconnectSocket();
  }, [removeSocketListeners]);

  // Join meeting.
  const joinCall = async (roomOverride?: string) => {
    if (!user) {
      setError("Please sign in before joining a meeting.");
      return;
    }

    const selectedRoom = (roomOverride ?? roomId).trim();

    if (!selectedRoom) {
      setError("Please enter a meeting room ID.");
      return;
    }

    if (joining || joined) return;

    try {
      setJoining(true);
      setError("");
      setStatus("Requesting camera and microphone access...");

      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      streamRef.current = stream;
      roomRef.current = selectedRoom;

      sessionStorage.setItem(
        ACTIVE_MEETING_KEY,
        JSON.stringify({
          roomId: selectedRoom,
          participantName: user.name || "Participant",
        })
      );

      if (localVideo.current) {
        localVideo.current.srcObject = stream;
      }

      removeSocketListeners();

      socket.on("existing-users", handleExistingUsers);
      socket.on("peer-signal", handlePeerSignal);
      socket.on("user-left", handleUserLeft);
      socket.on("meeting-started", handleMeetingStarted);
      socket.on("participants-list", handleParticipantsList);
      socket.on("receive-chat-message", handleReceiveChatMessage);
      socket.on("receive-chat-file", handleReceiveChatFile);

      setStatus("Connecting to meeting...");

      const enterRoom = () => {
        pendingEnterRoomRef.current = null;

        setDuration(0);
        setMeetingStartedAt(null);
        setJoined(true);

        socket.emit("join-room", {
          roomId: selectedRoom,
          participantName: user.name || "Participant",
        });
      };

      if (socket.connected) {
        enterRoom();
      } else {
        pendingEnterRoomRef.current = enterRoom;
        socket.once("connect", enterRoom);
        connectSocket();
      }
    } catch (err) {
      console.error("Video call error:", err);

      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;

      removeSocketListeners();

      setJoined(false);
      setStatus("Unable to start meeting.");
      setError(
        "Unable to access camera or microphone. Please check browser permissions."
      );

      roomRef.current = "";
    } finally {
      setJoining(false);
    }
  };

  // Automatically rejoin the previous meeting after a page refresh.
  useEffect(() => {
    if (!router.isReady || !user || autoRejoinAttemptedRef.current) {
      return;
    }

    const savedMeeting = sessionStorage.getItem(ACTIVE_MEETING_KEY);

    if (!savedMeeting) return;

    autoRejoinAttemptedRef.current = true;

    try {
      const meeting = JSON.parse(savedMeeting);

      if (
        typeof meeting.roomId !== "string" ||
        !meeting.roomId.trim()
      ) {
        sessionStorage.removeItem(ACTIVE_MEETING_KEY);
        return;
      }

      setRoomId(meeting.roomId);
      setStatus("Rejoining your previous meeting...");

      void joinCall(meeting.roomId);
    } catch (err) {
      console.error("Saved meeting recovery error:", err);
      sessionStorage.removeItem(ACTIVE_MEETING_KEY);
    }
  }, [router.isReady, user]);

  // Create a new meeting.
  const handleCreateMeeting = async () => {
    const newRoomId = window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : `yt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    setRoomId(newRoomId);
    await joinCall(newRoomId);
  };

  // Copy invitation link.
  const copyInvitationLink = async () => {
    try {
      const invitationLink =
        `${window.location.origin}/call?room=${encodeURIComponent(roomRef.current)}`;

      await navigator.clipboard.writeText(invitationLink);
      setStatus("Invitation link copied! Share it with participants.");
    } catch (err) {
      console.error("Copy link error:", err);
      setError("Unable to copy invitation link.");
    }
  };

  // Send a text message.
  const sendChatMessage = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const message = chatInput.trim();
    const activeRoomId = roomRef.current;

    if (!message || !activeRoomId || !socket.connected) return;

    socket.emit("send-chat-message", {
      roomId: activeRoomId,
      message,
    });

    setChatInput("");
  };

  // Add emoji to message input.
  const addEmoji = (emoji: string) => {
    setChatInput((previous) => previous + emoji);
  };

  // Send a file to participants.
  const sendChatFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    if (!file) return;

    setFileError("");

    if (file.size === 0) {
      setFileError("The selected file is empty.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setFileError("File size must be 5 MB or less.");
      event.target.value = "";
      return;
    }

    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
      setFileError("This file type is not supported.");
      event.target.value = "";
      return;
    }

    if (!roomRef.current || !socket.connected) {
      setFileError("You are not connected to the meeting.");
      event.target.value = "";
      return;
    }

    try {
      const fileData = new Uint8Array(await file.arrayBuffer());

      socket.emit(
        "send-chat-file",
        {
          roomId: roomRef.current,
          fileName: file.name,
          mimeType: file.type,
          fileSize: file.size,
          fileData,
        },
        (response: { ok: boolean; error?: string }) => {
          if (!response?.ok) {
            setFileError(response?.error || "Unable to send file.");
          }
        }
      );
    } catch (err) {
      console.error("File sending error:", err);
      setFileError("Unable to send this file.");
    }

    event.target.value = "";
  };

  // Download received file.
  const downloadChatFile = (file: ChatFileMessage) => {
    let bytes: Uint8Array;

    if (file.fileData instanceof ArrayBuffer) {
      bytes = new Uint8Array(file.fileData);
    } else if (file.fileData instanceof Uint8Array) {
      bytes = file.fileData;
    } else {
      bytes = new Uint8Array(file.fileData.data);
    }

    const safeBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(safeBuffer).set(bytes);

    const blob = new Blob([safeBuffer], {
      type: file.mimeType,
    });

    const url = URL.createObjectURL(blob);
    fileUrlsRef.current.push(url);

    const link = document.createElement("a");
    link.href = url;
    link.download = file.fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const formatFileSize = (bytes: number) => {
    return bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Microphone control.
  const toggleMic = () => {
    const track = streamRef.current?.getAudioTracks()[0];

    if (track) {
      track.enabled = !track.enabled;
      setMicOn(track.enabled);
    }
  };

  // Camera control.
  const toggleCamera = () => {
    const track = streamRef.current?.getVideoTracks()[0];

    if (track) {
      track.enabled = !track.enabled;
      setCameraOn(track.enabled);
    }
  };

  // Shared meeting timer.
  useEffect(() => {
    if (!joined || meetingStartedAt === null) return;

    const updateDuration = () => {
      setDuration(
        Math.max(0, Math.floor((Date.now() - meetingStartedAt) / 1000))
      );
    };

    updateDuration();

    const interval = setInterval(updateDuration, 1000);
    return () => clearInterval(interval);
  }, [joined, meetingStartedAt]);

  // Leave if user logs out.
  useEffect(() => {
    if (!user && joined) {
      leaveCall();
    }
  }, [user, joined, leaveCall]);

  // Attach local video.
  useEffect(() => {
    if (joined && localVideo.current && streamRef.current) {
      localVideo.current.srcObject = streamRef.current;
      localVideo.current.play().catch(console.error);
    }
  }, [joined]);

  // Cleanup on navigation or unmount.
  useEffect(() => {
    return () => {
      removeSocketListeners();

      const screenStream = screenStreamRef.current;

      if (screenStream) {
        screenStream.getTracks().forEach((track) => {
          track.onended = null;
          track.stop();
        });
      }

      screenStreamRef.current = null;

      peersRef.current.forEach((peer) => peer.destroy());
      peersRef.current.clear();

      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;

      fileUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      fileUrlsRef.current = [];

      disconnectSocket();
    };
  }, [removeSocketListeners]);

  // Format meeting duration.
  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    return [hours, minutes, remainingSeconds]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
  };

  // Authentication protection.
  if (!user) {
    return (
      <main className="min-h-screen bg-gray-100 dark:bg-gray-950 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-gray-100 rounded-2xl shadow-lg p-8 text-center">
          <h1 className="text-2xl font-bold mb-3">
            Sign in to use Video Call
          </h1>

          <p className="text-gray-600 dark:text-gray-400 mb-6">
            Please sign in to your YourTube account before joining a video meeting.
          </p>

          <Link
            href="/"
            className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-lg"
          >
            Go to Sign in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-100 text-gray-900 px-4 py-10 dark:bg-gray-950 dark:text-gray-100">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-10">
          <h1 className="text-3xl md:text-4xl font-bold">
            YourTube Video Call
          </h1>

          <p className="text-gray-600 dark:text-gray-400 mt-3">{status}</p>
        </div>

        {!joined ? (
          <div className="max-w-lg mx-auto bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-lg p-8">
            <h2 className="text-xl font-semibold mb-2">
              Start or Join a Meeting
            </h2>

            <p className="text-sm text-gray-600 dark:text-gray-400 mb-5">
              Create a new meeting or enter an existing meeting room ID.
            </p>

            <button
              onClick={handleCreateMeeting}
              disabled={joining}
              className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold py-3 rounded-lg mb-6"
            >
              {joining ? "Starting..." : "Create New Meeting"}
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="h-px bg-gray-300 dark:bg-gray-700 flex-1" />
              <span className="text-sm text-gray-500 dark:text-gray-400">
                OR JOIN EXISTING
              </span>
              <div className="h-px bg-gray-300 dark:bg-gray-700 flex-1" />
            </div>

            <label className="block font-medium mb-2 text-gray-800 dark:text-gray-200">
              Meeting Room ID
            </label>

            <input
              type="text"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              placeholder="Enter meeting room ID"
              className={`${inputClass} mb-5`}
            />

            <button
              onClick={() => joinCall()}
              disabled={joining}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-3 rounded-lg"
            >
              {joining ? "Joining..." : "Join Meeting"}
            </button>

            {joining && (
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">
                Reconnecting to your meeting...
              </p>
            )}

            {error && (
              <p className="text-red-600 dark:text-red-400 mt-4">{error}</p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <section className="lg:col-span-2 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-lg p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-xl font-semibold">
                    Meeting Room: {roomRef.current}
                  </h2>

                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    Meeting Duration: {formatDuration(duration)}
                  </p>

                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Participants: {participants.length}
                  </p>
                </div>

                <button
                  onClick={copyInvitationLink}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
                >
                  Copy Invitation Link
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <video
                    ref={localVideo}
                    autoPlay
                    muted
                    playsInline
                    className="w-full aspect-video bg-black rounded-xl object-contain"
                  />

                  <p className="mt-2 text-center font-medium">
                    {isScreenSharing ? "Your Screen" : user.name || "You"}

                    {currentParticipant?.raisedHand && (
                      <span className="ml-2" title="Hand raised">
                        ✋
                      </span>
                    )}

                    {currentParticipant?.isHost && (
                      <span className="ml-2 text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-1 rounded-full">
                        Host
                      </span>
                    )}
                  </p>
                </div>

                {remoteVideos.map((item) => {
                  const participant = participants.find(
                    (person) => person.id === item.peerId
                  );

                  return (
                    <RemoteVideoPlayer
                      key={item.peerId}
                      stream={item.stream}
                      name={participant?.name || "Participant"}
                      isHost={participant?.isHost || false}
                      raisedHand={participant?.raisedHand || false}
                    />
                  );
                })}
              </div>

              {remoteVideos.length === 0 && (
                <p className="text-center text-gray-500 dark:text-gray-400 mt-6">
                  Waiting for another participant to join...
                </p>
              )}

              <div className="flex flex-wrap justify-center gap-3 mt-8">
                <button
                  onClick={toggleMic}
                  className="bg-gray-800 hover:bg-gray-700 text-white px-5 py-3 rounded-lg"
                >
                  {micOn ? "Mute Microphone" : "Unmute Microphone"}
                </button>

                <button
                  onClick={toggleCamera}
                  className="bg-gray-800 hover:bg-gray-700 text-white px-5 py-3 rounded-lg"
                >
                  {cameraOn ? "Turn Camera Off" : "Turn Camera On"}
                </button>

                <button
                  onClick={toggleRaisedHand}
                  disabled={!currentParticipant}
                  className={`${
                    currentParticipant?.raisedHand
                      ? "bg-yellow-500 hover:bg-yellow-600"
                      : "bg-gray-800 hover:bg-gray-700"
                  } disabled:opacity-50 text-white px-5 py-3 rounded-lg`}
                >
                  {currentParticipant?.raisedHand
                    ? "✋ Lower Hand"
                    : "✋ Raise Hand"}
                </button>

                <button
                  onClick={toggleScreenSharing}
                  disabled={!isScreenSharing && remoteVideos.length === 0}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 py-3 rounded-lg"
                >
                  {isScreenSharing ? "Stop Sharing" : "Share Screen"}
                </button>

                <button
                  onClick={leaveCall}
                  className="bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-lg"
                >
                  Leave Meeting
                </button>
              </div>

              {error && (
                <p className="text-red-600 dark:text-red-400 text-center mt-4">
                  {error}
                </p>
              )}
            </section>

            <aside className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-lg p-5">
              <h2 className="text-lg font-semibold mb-4">
                Participants ({participants.length})
              </h2>

              {participants.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400 text-sm">
                  Loading participants...
                </p>
              ) : (
                <div className="space-y-3">
                  {participants.map((participant) => (
                    <div
                      key={participant.id}
                      className="flex items-center justify-between gap-2 border-b border-gray-200 dark:border-gray-700 pb-3"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          {participant.name}
                          {participant.id === socket.id && " (You)"}

                          {participant.raisedHand && (
                            <span className="ml-2" title="Hand raised">
                              ✋
                            </span>
                          )}
                        </p>

                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {participant.isHost ? "Meeting host" : "Participant"}
                        </p>
                      </div>

                      {participant.isHost && (
                        <span className="shrink-0 text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-1 rounded-full">
                          Host
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </aside>

            {/* In-call chat */}
            <section className="lg:col-span-3 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-lg p-5">
              <h2 className="text-lg font-semibold mb-4">In-call Chat</h2>

              <div
                className="h-64 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 p-3 space-y-3"
                aria-live="polite"
                aria-label="Meeting chat messages"
              >
                {chatMessages.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-10">
                    No messages yet. Say hello to the participants!
                  </p>
                ) : (
                  chatMessages.map((chatMessage) => (
                    <div key={chatMessage.id} className="break-words">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-semibold text-sm">
                          {chatMessage.senderName}
                          {chatMessage.senderId === socket.id ? " (You)" : ""}
                        </span>

                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {new Date(chatMessage.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap">
                        {chatMessage.message}
                      </p>
                    </div>
                  ))
                )}
              </div>

              {/* Received files */}
              {chatFiles.length > 0 && (
                <div className="mt-4 space-y-2">
                  <h3 className="font-semibold text-sm">Shared Files</h3>

                  {chatFiles.map((file) => (
                    <div
                      key={file.id}
                      className="flex flex-wrap items-center justify-between gap-3 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg p-3"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm break-all">
                          📎 {file.fileName}
                        </p>

                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Shared by {file.senderName} · {formatFileSize(file.fileSize)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => downloadChatFile(file)}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-lg text-sm"
                      >
                        Download
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Emoji buttons */}
              <div className="flex flex-wrap gap-2 mt-3 mb-3">
                {["😀", "😂", "❤️", "👍", "🎉", "😍", "🙏", "🔥"].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => addEmoji(emoji)}
                    className="text-xl hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg p-2"
                    aria-label={`Add ${emoji} emoji`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* Chat input and attachment */}
              <form
                onSubmit={sendChatMessage}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  maxLength={1000}
                  placeholder="Write a message..."
                  aria-label="Write a chat message"
                  className="flex-1 min-w-0 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-700 rounded-lg px-4 py-3 outline-none focus:border-blue-500 placeholder:text-gray-400 dark:placeholder:text-gray-500"
                />

                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={sendChatFile}
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-gray-700 hover:bg-gray-800 text-white px-4 py-3 rounded-lg"
                >
                  📎 Attach
                </button>

                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-6 py-3 rounded-lg"
                >
                  Send
                </button>
              </form>

              {fileError && (
                <p className="text-red-600 dark:text-red-400 text-sm mt-2">
                  {fileError}
                </p>
              )}

              <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                Maximum message length: 1000 characters. Maximum file size: 5 MB.
                Chat and shared files are not saved after the meeting ends.
              </p>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

// Display remote video and participant name.
function RemoteVideoPlayer({
  stream,
  name,
  isHost,
  raisedHand,
}: {
  stream: MediaStream;
  name: string;
  isHost: boolean;
  raisedHand: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(console.error);
    }
  }, [stream]);

  return (
    <div>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="w-full aspect-video bg-black rounded-xl object-contain"
      />

      <p className="mt-2 text-center font-medium">
        {name}

        {raisedHand && (
          <span className="ml-2" title="Hand raised">
            ✋
          </span>
        )}

        {isHost && (
          <span className="ml-2 text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-1 rounded-full">
            Host
          </span>
        )}
      </p>
    </div>
  );
}
