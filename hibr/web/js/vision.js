// Runs the MediaPipe hands model on the camera picture. It ships with the app; nothing is fetched
// from anywhere else.

const script = (src) =>
  new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = src;
    s.crossOrigin = "anonymous";
    s.onload = ok;
    s.onerror = () => no(new Error(`could not load ${src}`));
    document.head.append(s);
  });

export class Vision {
  async load() {
    const at = (file) => new URL(`../vendor/hands/${file}`, import.meta.url).href;
    await script(at("hands.js"));
    this.model = new window.Hands({ locateFile: at });
    this.model.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: 0.55, minTrackingConfidence: 0.5, selfieMode: false });
    this.model.onResults((r) => {
      this.found = r.multiHandLandmarks ?? [];
      this.onPicture?.(r.image);
    });
    const blank = Object.assign(document.createElement("canvas"), { width: 320, height: 180 });
    blank.getContext("2d").fillRect(0, 0, 320, 180);
    await this.model.initialize();
    await this.model.send({ image: blank });
  }

  /** Finds the hands. The picture they were found in goes to onPicture, so that the two belong together. */
  look(video) {
    this.busy = this.#look(video);
    return this.busy;
  }

  /** Waits for a picture that is still being worked on. */
  async idle() {
    await this.busy?.catch(() => {});
  }

  async #look(video) {
    this.found = [];
    await this.model.send({ image: video });
    return this.found;
  }
}
