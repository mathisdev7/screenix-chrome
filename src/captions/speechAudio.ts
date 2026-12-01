import type { LoadedAudioTrack } from "@/render/audioTracks";
import { SPEECH_SAMPLE_RATE } from "./speechWindows";

export function speechTrack(tracks: readonly LoadedAudioTrack[]): LoadedAudioTrack | null {
  return tracks.find((track) => track.info.kind === "microphone") ?? tracks[0] ?? null;
}

export async function speechSamples(track: LoadedAudioTrack): Promise<Float32Array> {
  const length = Math.max(1, Math.ceil(track.buffer.duration * SPEECH_SAMPLE_RATE));
  const context = new OfflineAudioContext(1, length, SPEECH_SAMPLE_RATE);
  const source = new AudioBufferSourceNode(context, { buffer: track.buffer });
  source.connect(context.destination);
  source.start();
  return (await context.startRendering()).getChannelData(0);
}
