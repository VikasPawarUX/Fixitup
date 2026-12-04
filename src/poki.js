// Thin wrapper around the Poki SDK v2: loading, gameplay events, commercial and rewarded breaks.
// Every call is safe when the SDK is missing (local development, ad blockers), so the game never waits on it.
const sdk = () => window.PokiSDK;
const timeout = (p, ms, fallback) => Promise.race([p, new Promise(r => setTimeout(() => r(fallback), ms))]);
const qs = new URLSearchParams(location.search);

export const poki = {
  ready: false, playing: false, inAd: false, isLoaded: false,
  // set by the game: called with true when an ad starts and false when it ends
  onAd: () => {},

  async init() {
    try {
      // the SDK script loads async (it must never hold up the game's own scripts): wait for it to arrive
      const tag = document.getElementById('poki-sdk');
      if (!sdk() && tag) await timeout(new Promise(r => { tag.addEventListener('load', r, { once: true }); tag.addEventListener('error', r, { once: true }); }), 4000);
      if (!sdk()) return;
      await timeout(sdk().init(), 3000);
      this.ready = true;
      // debug mode shows fake ads; on by default on localhost, or force with ?pokiDebug
      if (qs.has('pokiDebug') || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) sdk().setDebug(true);
      // the game does not wait for the SDK to open: whatever it reported meanwhile is passed on now, in order
      if (this.isLoaded) sdk().gameLoadingFinished();
      if (this.playing) sdk().gameplayStart();
    } catch (e) { this.ready = false; }
  },
  // the game is up (once; told to the SDK as soon as it is ready, if it is not yet)
  loaded() { if (this.isLoaded) return; this.isLoaded = true; try { this.ready && sdk().gameLoadingFinished(); } catch (e) {} },
  start() { if (this.playing) return; this.playing = true; try { this.ready && this.isLoaded && sdk().gameplayStart(); } catch (e) {} },
  stop() { if (!this.playing) return; this.playing = false; try { this.ready && sdk().gameplayStop(); } catch (e) {} },

  // Shared ad runner: stops gameplay, mutes and blocks input through onAd, always resolves.
  async _ad(call) {
    if (!this.ready || this.inAd) return false;
    this.stop();
    this.inAd = true;
    let started = false;
    try {
      return await call(() => { started = true; this.onAd(true); });
    } catch (e) {
      return false;
    } finally {
      this.inAd = false;
      if (started) this.onAd(false);
    }
  },

  // Interstitial at a natural break (between levels). The SDK caps how often it actually shows.
  commercialBreak() {
    return this._ad(onStart => sdk().commercialBreak(onStart).then(() => true));
  },

  // Rewarded ad; resolves true only if the player watched it to the end.
  rewardedBreak() {
    return this._ad(onStart => sdk().rewardedBreak({ size: 'small', onStart }).then(w => !!w));
  },
};
