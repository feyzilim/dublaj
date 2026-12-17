// Collect mono samples from the current video on the audio rendering thread.
// The output buffer stays silent. Only the existing playback graph is audible.
class DublajCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    // Keep short pauses between words visible to the phrase detector.
    this.buffer=new Float32Array(1024);
    this.used=0;
    this.open=true;
    this.port.onmessage=event=>{
      this.used=0;
      if (event.data==='stop') this.open=false;
    };
  }
  process(inputs) {
    if (!this.open) return false;
    const channel=inputs[0]?.[0];
    if (!channel) return true;
    let at=0;
    while (at<channel.length) {
      const count=Math.min(this.buffer.length-this.used,channel.length-at);
      this.buffer.set(channel.subarray(at,at+count),this.used);
      this.used+=count;
      at+=count;
      if (this.used===this.buffer.length) {
        this.port.postMessage(this.buffer,[this.buffer.buffer]);
        this.buffer=new Float32Array(1024);
        this.used=0;
      }
    }
    return true;
  }
}
registerProcessor('dublaj-capture',DublajCapture);
