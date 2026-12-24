/**
 * Existing flute-education single-note timbre (fundamental, 2nd/3rd
 * harmonics and breath attack), carried over from the original app.
 * A context/voice is created lazily on a user's interaction; no external
 * audio asset or new music is introduced.
 */
const SOUND_PREF = "fluteEdu.3dSound";
const LEGACY_PREF = "fluteEdu.v2";
const MAX_VOICES = 3;

function loadPreference(){
  try {
    const saved = globalThis.localStorage?.getItem(SOUND_PREF);
    if (saved === "on" || saved === "off") return saved === "on";
    const legacy = JSON.parse(globalThis.localStorage?.getItem(LEGACY_PREF) || "null");
    return legacy?.soundOn !== false;
  } catch (_) { return true; }
}
function savePreference(enabled){
  try { globalThis.localStorage?.setItem(SOUND_PREF, enabled ? "on" : "off"); }
  catch (_) { /* private mode or storage blocked */ }
}
const safe = fn => { try { return fn(); } catch (_) {} };

export function createAudio3d({onChange = () => {}, onError = () => {}} = {}){
  let enabled = loadPreference();
  let ctx = null, master = null, pendingResume = null, disposed = false;
  let lastError = "", lastErrorAt = 0;
  const voices = new Set();

  function report(message){
    const now = Date.now();
    if (message === lastError && now - lastErrorAt < 1500) return;
    lastError = message; lastErrorAt = now;
    safe(() => onError(message));
  }

  function destroyVoice(voice){
    if (!voice || voice.finished) return;
    voice.finished = true;
    voices.delete(voice);
    clearTimeout(voice.cleanupTimer);
    for (const source of voice.sources){
      source.onended = null;
      safe(() => source.stop());
    }
    for (const node of voice.nodes) safe(() => node.disconnect());
    voice.sources.length = 0;
    voice.nodes.length = 0;
  }

  function releaseVoice(voice){
    if (!voice || voice.released || voice.finished) return;
    voice.released = true;
    const now = voice.ctx.currentTime;
    safe(() => {
      voice.env.gain.cancelScheduledValues(now);
      voice.env.gain.setTargetAtTime(0, now, .025);
    });
    for (const source of voice.sources) safe(() => source.stop(now + .10));
    // If the context is suspended, the 'ended' event may not arrive.
    clearTimeout(voice.cleanupTimer);
    voice.cleanupTimer = setTimeout(() => destroyVoice(voice), 240);
  }

  function stopKind(kind){
    for (const voice of [...voices]) if (voice.kind === kind) releaseVoice(voice);
  }
  function stopAll(){
    // Immediate disconnect also cancels pending sources in suspended contexts.
    for (const voice of [...voices]) destroyVoice(voice);
  }

  function unlock(){
    if (!enabled || disposed) return false;
    try {
      if (!ctx || ctx.state === "closed"){
        pendingResume = null;
        safe(() => master?.disconnect());
        stopAll();
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Audio) throw new Error("Web Audio unavailable");
        ctx = new Audio();
        master = ctx.createGain();
        master.gain.value = enabled ? .8 : 0;
        master.connect(ctx.destination);
      }
      if (ctx.state !== "running" && !pendingResume && typeof ctx.resume === "function"){
        // Do not await before scheduling playback: mobile browser autoplay
        // policies require resume() to be called in the actual input gesture.
        const resumeContext = ctx;
        pendingResume = Promise.resolve(resumeContext.resume())
          .catch(() => {
            if (ctx !== resumeContext || disposed) return;
            stopAll();
            report("화면의 소리 버튼을 다시 눌러 소리를 시작하세요.");
          })
          .finally(() => { if (ctx === resumeContext) pendingResume = null; });
      }
      return true;
    } catch (_) {
      safe(() => master?.disconnect());
      safe(() => ctx?.close()?.catch?.(() => {}));
      master = null; ctx = null; pendingResume = null;
      report("이 기기에서는 플루트 소리를 시작할 수 없어요.");
      return false;
    }
  }

  function setEnabled(next){
    if (disposed) return false;
    const value = Boolean(next), changed = value !== enabled;
    enabled = value;
    savePreference(enabled);
    if (master) master.gain.value = enabled ? .8 : 0;
    if (!enabled) stopAll();
    else unlock();
    if (changed) safe(() => onChange(enabled));
    return enabled;
  }

  function play(midi, durationSec = 1.2, kind = "preview"){
    if (!enabled || disposed || !Number.isFinite(midi) || midi < 0 || midi > 127) return false;
    if (!unlock()) return false;
    let voice = null;
    try {
      const duration = Number.isFinite(durationSec) ? Math.min(10, Math.max(.12, durationSec)) : 1.2;
      const start = ctx.currentTime + .01;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      if (kind === "preview") stopKind("preview");
      // Strict upper bound, including voices still fading out.
      while (voices.size >= MAX_VOICES) destroyVoice(voices.values().next().value);
      const env = ctx.createGain();
      voice = {ctx, env, kind, nodes:[env], sources:[], released:false, finished:false, ended:0, cleanupTimer:null};
      voices.add(voice);
      const track = node => { voice.nodes.push(node); return node; };
      const trackSource = source => {
        track(source);
        voice.sources.push(source);
        source.onended = () => {
          if (!voice.finished && ++voice.ended === voice.sources.length) destroyVoice(voice);
        };
        return source;
      };
      env.gain.setValueAtTime(0, start);
      env.gain.setTargetAtTime(1, start, .02);
      env.gain.setTargetAtTime(.7, start + .06, .04);
      env.gain.setTargetAtTime(0, start + Math.max(.12, duration - .35), .12);
      const lp = track(ctx.createBiquadFilter());
      lp.type = "lowpass"; lp.frequency.value = 4000;
      env.connect(lp); lp.connect(master);
      const stopAt = start + duration + .8;
      // The three original sine harmonics and their original amplitude ratios.
      for (const [mult, gainValue] of [[1,.22],[2,.062],[3,.026]]){
        const osc = trackSource(ctx.createOscillator()), gain = track(ctx.createGain());
        osc.type = "sine"; osc.frequency.value = freq * mult;
        gain.gain.value = gainValue;
        osc.connect(gain); gain.connect(env);
        osc.start(start); osc.stop(stopAt);
      }
      // Preserve the short breath/noise attack from the old educational tone.
      const nBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .08), ctx.sampleRate);
      const channel = nBuf.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
      const noise = trackSource(ctx.createBufferSource());
      noise.buffer = nBuf;
      const bp = track(ctx.createBiquadFilter()), noiseGain = track(ctx.createGain());
      bp.type = "bandpass"; bp.frequency.value = Math.min(freq * 2, 8000); bp.Q.value = 1.5;
      noiseGain.gain.setValueAtTime(.0001, start);
      noiseGain.gain.setTargetAtTime(.15, start, .01);
      noiseGain.gain.setTargetAtTime(0, start + .05, .02);
      noise.connect(bp); bp.connect(noiseGain); noiseGain.connect(lp);
      noise.start(start); noise.stop(start + .12);
      // Fallback cleanup if an ended event is lost or playback is interrupted.
      voice.cleanupTimer = setTimeout(() => destroyVoice(voice), (duration + 2) * 1000);
      return true;
    } catch (_) {
      destroyVoice(voice);
      report("플루트 소리를 재생할 수 없어요. 소리 버튼을 확인해 주세요.");
      return false;
    }
  }

  const visibilityChanged = () => { if (globalThis.document?.hidden) stopAll(); };
  globalThis.document?.addEventListener("visibilitychange", visibilityChanged);
  globalThis.addEventListener?.("pagehide", stopAll);

  function dispose(){
    if (disposed) return;
    disposed = true;
    stopAll();
    globalThis.document?.removeEventListener("visibilitychange", visibilityChanged);
    globalThis.removeEventListener?.("pagehide", stopAll);
    safe(() => master?.disconnect());
    safe(() => ctx?.close()?.catch?.(() => {}));
    master = null; ctx = null; pendingResume = null;
  }

  return {get enabled(){ return enabled; }, setEnabled, unlock, play, stopKind, stopAll, dispose};
}
