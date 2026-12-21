// Playback state for the theater, shaped so that a watch party can replace
// the solo session later without touching the player.
//
// The state is a reference point rather than a stream of positions: "at time
// `at`, the film was at `position` and was (or wasn't) playing". Anyone can
// work out where the film should be right now from that, so a shared session
// (e.g. a Yjs map) only has to sync this small object when someone presses
// play, pauses or seeks. The player is told what to do through `dispatch`
// and follows whatever state the session holds.

export type PlaybackState = {
  playing: boolean;
  /** Seconds into the film at time `at`. */
  position: number;
  /** Clock time (ms, from the session's `now`) when `position` was true. */
  at: number;
  rate: number;
};

export type Command =
  | { type: "play"; position: number }
  | { type: "pause"; position: number }
  | { type: "seek"; position: number };

export interface Session {
  /** The session's clock. A shared session corrects this for clock skew. */
  now(): number;
  getState(): PlaybackState;
  dispatch(command: Command): void;
  subscribe(listener: (state: PlaybackState) => void): () => void;
}

/** Where the film should be at clock time `now`. */
export function expectedPosition(state: PlaybackState, now: number): number {
  if (!state.playing) return state.position;
  return state.position + ((now - state.at) / 1000) * state.rate;
}

/** A session for one viewer: state lives in memory. */
export class LocalSession implements Session {
  private state: PlaybackState;
  private listeners = new Set<(state: PlaybackState) => void>();

  constructor(position = 0) {
    this.state = { playing: false, position, at: this.now(), rate: 1 };
  }

  now(): number {
    return performance.now();
  }

  getState(): PlaybackState {
    return this.state;
  }

  dispatch(command: Command): void {
    const playing =
      command.type === "play"
        ? true
        : command.type === "pause"
          ? false
          : this.state.playing;
    this.state = {
      ...this.state,
      playing,
      position: Math.max(0, command.position),
      at: this.now(),
    };
    for (const listener of this.listeners) listener(this.state);
  }

  subscribe(listener: (state: PlaybackState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

type AttachOptions = {
  /**
   * What to do when the video stalls to buffer. "rebase" (solo) moves the
   * session's reference point to wherever the video got to. A watch party
   * would rather let a slow viewer catch up, so it wouldn't rebase.
   */
  onStall?: "rebase" | "catch-up";
  /** Called when the browser refuses to play (e.g. no click yet). */
  onBlocked?: () => void;
};

/**
 * Keep `video` following `session`. Returns a function that detaches it.
 *
 * Small drift is evened out by nudging the playback rate; anything over a
 * second is fixed with a seek. Plays and pauses that don't come from the
 * session (media keys, picture-in-picture controls) are sent to it as
 * commands, so everyone sharing the session would see them.
 */
export function attachVideo(
  video: HTMLVideoElement,
  session: Session,
  { onStall = "rebase", onBlocked }: AttachOptions = {},
): () => void {
  const apply = (state: PlaybackState) => {
    const target = expectedPosition(state, session.now());
    if (Math.abs(video.currentTime - target) > 0.25) {
      video.currentTime = target;
    }
    video.playbackRate = state.rate;
    if (state.playing && video.paused) {
      video.play().catch((error: DOMException) => {
        if (error.name === "NotAllowedError") {
          session.dispatch({ type: "pause", position: video.currentTime });
          onBlocked?.();
        }
      });
    } else if (!state.playing && !video.paused) {
      video.pause();
    }
  };

  const correctDrift = () => {
    const state = session.getState();
    // Still buffering: "waiting"/"playing" handle that, so don't chase it.
    if (video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) return;
    if (!state.playing || video.paused || video.seeking) return;
    const drift = video.currentTime - expectedPosition(state, session.now());
    if (Math.abs(drift) > 1) {
      video.currentTime -= drift;
    } else if (Math.abs(drift) > 0.15) {
      const nudge = Math.max(-0.05, Math.min(0.05, drift * 0.5));
      video.playbackRate = state.rate - nudge;
    } else {
      video.playbackRate = state.rate;
    }
  };

  // The video was played or paused by something other than the session.
  const onPlayPause = () => {
    const state = session.getState();
    if (video.paused === !state.playing) return;
    session.dispatch({
      type: video.paused ? "pause" : "play",
      position: video.currentTime,
    });
  };

  const onWaiting = () => {
    const state = session.getState();
    if (onStall === "rebase" && state.playing) {
      session.dispatch({ type: "seek", position: video.currentTime });
    }
  };

  // Rebase again once it's moving: the session's clock kept running while
  // the video waited, so the reference point is stale by the stall's length.
  const onPlaying = onWaiting;

  const onEnded = () => {
    session.dispatch({ type: "pause", position: video.duration });
  };

  const unsubscribe = session.subscribe(apply);
  const timer = window.setInterval(correctDrift, 500);
  video.addEventListener("play", onPlayPause);
  video.addEventListener("pause", onPlayPause);
  video.addEventListener("waiting", onWaiting);
  video.addEventListener("playing", onPlaying);
  video.addEventListener("ended", onEnded);
  apply(session.getState());

  return () => {
    unsubscribe();
    window.clearInterval(timer);
    video.removeEventListener("play", onPlayPause);
    video.removeEventListener("pause", onPlayPause);
    video.removeEventListener("waiting", onWaiting);
    video.removeEventListener("playing", onPlaying);
    video.removeEventListener("ended", onEnded);
  };
}
