
import { useEffect, useRef, useState } from "react";
import Peer from "simple-peer";
import { socket, connectSocket, disconnectSocket } from "@/video-call/socket";
import { createPeer } from "@/video-call/peer";

export default function VideoCall() {
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const peerRef = useRef<Peer.Instance | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const [roomId, setRoomId] = useState("");
  const [joined, setJoined] = useState(false);
  const [status, setStatus] = useState("Not connected");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  useEffect(() => {
    return () => {
      screenStreamRef.current?.getTracks().forEach((track) => track.stop());
      peerRef.current?.destroy();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      disconnectSocket();
    };
  }, []);

  const joinCall = async () => {
    if (!roomId.trim()) {
      alert("Please enter a room ID");
      return;
    }

    try {
      setStatus("Accessing camera and microphone...");

      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      streamRef.current = stream;

      if (localVideo.current) {
        localVideo.current.srcObject = stream;
      }

      connectSocket();
      socket.emit("join-room", { roomId });

      setJoined(true);
      setStatus("Waiting for another participant...");

      socket.on("user-joined", ({ userId }) => {
        setStatus("Participant joined. Connecting...");

        const peer = createPeer(
          true,
          stream,
          (signal) => {
            socket.emit("peer-signal", { target: userId, signal, roomId });
          },
          (remoteStream) => {
            if (remoteVideo.current) {
              remoteVideo.current.srcObject = remoteStream;
            }
            setStatus("Connected");
          },
          () => setStatus("Call ended"),
          (error) => setStatus(error.message)
        );

        peerRef.current = peer;
      });

      socket.on("peer-signal", ({ sender, signal }) => {
        if (peerRef.current) {
          peerRef.current.signal(signal);
          return;
        }

        const peer = createPeer(
          false,
          stream,
          (response) => {
            socket.emit("peer-signal", {
              target: sender,
              signal: response,
              roomId,
            });
          },
          (remoteStream) => {
            if (remoteVideo.current) {
              remoteVideo.current.srcObject = remoteStream;
            }
            setStatus("Connected");
          },
          () => setStatus("Call ended"),
          (error) => setStatus(error.message)
        );

        peerRef.current = peer;
        peer.signal(signal);
      });
    } catch (error) {
      console.error(error);
      setStatus("Camera or microphone access failed");
    }
  };

  const stopScreenSharing = () => {
    const screenTrack = screenStreamRef.current?.getVideoTracks()[0];
    const cameraTrack = streamRef.current?.getVideoTracks()[0];

    if (screenTrack && cameraTrack && peerRef.current) {
      try {
        peerRef.current.replaceTrack(
          screenTrack,
          cameraTrack,
          streamRef.current!
        );
      } catch (error) {
        console.error("Could not restore camera:", error);
      }
    }

    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;

    if (localVideo.current && streamRef.current) {
      localVideo.current.srcObject = streamRef.current;
    }

    setIsScreenSharing(false);
    setStatus("Connected");
  };

  const startScreenSharing = async () => {
    if (!peerRef.current || !streamRef.current) {
      setStatus("Wait for a participant to connect before sharing your screen.");
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setStatus("Screen sharing is not supported by this browser.");
      return;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      const screenTrack = screenStream.getVideoTracks()[0];
      const cameraTrack = streamRef.current.getVideoTracks()[0];

      if (!screenTrack || !cameraTrack) {
        screenStream.getTracks().forEach((track) => track.stop());
        setStatus("Unable to access the screen video.");
        return;
      }

      screenStreamRef.current = screenStream;

      peerRef.current.replaceTrack(
        cameraTrack,
        screenTrack,
        streamRef.current
      );

      if (localVideo.current) {
        localVideo.current.srcObject = screenStream;
      }

      setIsScreenSharing(true);
      setStatus("You are sharing your screen");

      screenTrack.onended = () => {
        stopScreenSharing();
      };
    } catch (error) {
      console.error("Screen sharing error:", error);
      setStatus("Screen sharing was cancelled or could not start.");
    }
  };

  const toggleScreenSharing = () => {
    if (isScreenSharing) {
      stopScreenSharing();
    } else {
      startScreenSharing();
    }
  };

  const leaveCall = () => {
    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;

    peerRef.current?.destroy();
    peerRef.current = null;

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (localVideo.current) localVideo.current.srcObject = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;

    socket.emit("leave-room", { roomId });
    socket.off("user-joined");
    socket.off("peer-signal");

    disconnectSocket();

    setJoined(false);
    setIsScreenSharing(false);
    setStatus("Call ended");
  };

  const toggleMute = () => {
    const audioTrack = streamRef.current?.getAudioTracks()[0];

    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setMuted(!audioTrack.enabled);
    }
  };

  const toggleCamera = () => {
    const videoTrack = streamRef.current?.getVideoTracks()[0];

    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setCameraOff(!videoTrack.enabled);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-2">Video Meeting</h1>
      <p className="text-gray-600 mb-6">{status}</p>

      {!joined && (
        <div className="flex gap-3 mb-6">
          <input
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            placeholder="Enter meeting room ID"
            className="border rounded-lg px-4 py-3 flex-1"
          />

          <button
            onClick={joinCall}
            className="bg-red-600 text-white px-6 py-3 rounded-lg"
          >
            Join Call
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-black rounded-xl overflow-hidden">
          <video
            ref={localVideo}
            autoPlay
            muted
            playsInline
            className="w-full aspect-video object-cover"
          />
          <p className="text-white p-2">
            {isScreenSharing ? "Your Screen" : "You"}
          </p>
        </div>

        <div className="bg-black rounded-xl overflow-hidden">
          <video
            ref={remoteVideo}
            autoPlay
            playsInline
            className="w-full aspect-video object-cover"
          />
          <p className="text-white p-2">Participant</p>
        </div>
      </div>

      {joined && (
        <div className="flex flex-wrap gap-3 justify-center mt-6">
          <button
            onClick={toggleMute}
            className="bg-gray-800 text-white px-5 py-3 rounded-lg"
          >
            {muted ? "Unmute" : "Mute"}
          </button>

          <button
            onClick={toggleCamera}
            className="bg-gray-800 text-white px-5 py-3 rounded-lg"
          >
            {cameraOff ? "Camera On" : "Camera Off"}
          </button>

          <button
            onClick={toggleScreenSharing}
            className="bg-blue-600 text-white px-5 py-3 rounded-lg"
          >
            {isScreenSharing ? "Stop Sharing" : "Share Screen"}
          </button>

          <button
            onClick={leaveCall}
            className="bg-red-600 text-white px-5 py-3 rounded-lg"
          >
            Leave Call
          </button>
        </div>
      )}
    </div>
  );
}
