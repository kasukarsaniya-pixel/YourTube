
import Peer from "simple-peer";

export function createPeer(
  initiator: boolean,
  stream: MediaStream,
  onSignal: (data: any) => void,
  onStream: (stream: MediaStream) => void,
  onClose: () => void,
  onError: (error: Error) => void
) {
  const peer = new Peer({
    initiator,
    trickle: true,
    stream,
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    },
  });

  peer.on("signal", onSignal);
  peer.on("stream", onStream);
  peer.on("close", onClose);
  peer.on("error", onError);

  return peer;
}
