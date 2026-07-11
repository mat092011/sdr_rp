export interface RealtimeConnection {
  send: (event: object) => void;
  close: () => void;
  micStream: MediaStream;
}

export interface CreateRealtimeConnectionOptions {
  clientSecret: string;
  model: string;
  // Realtime events are intentionally untyped until the protocol is wrapped in a shared schema.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onEvent: (event: any) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
}

/**
 * Establishes the browser side of an OpenAI Realtime WebRTC session.
 * TODO: migrate Train's equivalent WebRTC transport here once its regression suite permits it.
 */
export async function createRealtimeConnection(
  options: CreateRealtimeConnectionOptions,
): Promise<RealtimeConnection> {
  const micStream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
  const pc = new RTCPeerConnection();
  const dc = pc.createDataChannel('oai-events');

  try {
    micStream.getTracks().forEach((track) => pc.addTrack(track, micStream));
    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) options.onRemoteStream(stream);
    };
    pc.onconnectionstatechange = () => options.onConnectionStateChange?.(pc.connectionState);
    dc.onopen = () => options.onEvent({ type: 'connection.open' });
    dc.onmessage = (message) => {
      try {
        options.onEvent(JSON.parse(String(message.data)));
      } catch {
        // Ignore malformed events from the Realtime data channel.
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const answer = await fetch(`https://api.openai.com/v1/realtime/calls?model=${encodeURIComponent(options.model)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${options.clientSecret}`, 'Content-Type': 'application/sdp' },
      body: offer.sdp,
    });
    if (!answer.ok) throw new Error('Realtime SDP exchange failed');
    await pc.setRemoteDescription({ type: 'answer', sdp: await answer.text() });
  } catch (error) {
    dc.close();
    pc.close();
    micStream.getTracks().forEach((track) => track.stop());
    throw error;
  }

  let closed = false;

  return {
    send: (event) => {
      if (dc.readyState === 'open') dc.send(JSON.stringify(event));
    },
    close: () => {
      if (closed) return;
      closed = true;
      try {
        dc.close();
      } catch {
        // The data channel may already be closed after a transport failure.
      }
      try {
        pc.close();
      } catch {
        // Closing an already-closed peer connection is safe to ignore.
      }
      micStream.getTracks().forEach((track) => track.stop());
    },
    micStream,
  };
}
