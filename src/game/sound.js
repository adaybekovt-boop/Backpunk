// [STUB: Sound — undecided, event hook placeholder with no final audio yet]

export function createSoundStub() {
  let muted = false
  const history = []

  function play(eventName, payload = {}) {
    history.push({ time: Date.now(), eventName, payload })
    if (history.length > 50) history.shift()
    if (muted) return
    // No-op stub: real audio clips / WebAudio synthesis plug in here later.
  }

  return {
    play,
    isMuted: () => muted,
    toggleMute: () => { muted = !muted; return muted },
    getHistory: () => history
  }
}
