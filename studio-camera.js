/* Browser capture lifecycle. The caller owns the abort signal for the current session. */
const StudioCamera = (() => {
  function playPreview(video,signal) {
    return new Promise((resolve,reject) => {
      const finish = error => {
        clearTimeout(timer);
        signal.removeEventListener("abort",cancel);
        if (error) reject(error);
        else resolve();
      };
      const cancel = () => finish(signal.reason);
      const timer = setTimeout(() => finish(new Error("preview-timeout")),8000);
      signal.addEventListener("abort",cancel,{once:true});
      Promise.resolve(video.play()).then(() => finish(),() => finish(new Error("preview-failed")));
    });
  }

  async function open(video,signal,onConnecting,onEnded) {
    if (!isSecureContext) throw new Error("insecure-camera");
    const policy = document.permissionsPolicy ?? document.featurePolicy;
    if (policy?.allowsFeature("camera") === false) throw new Error("camera-policy");
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("camera-unsupported");

    const media = await navigator.mediaDevices.getUserMedia({
      video:{width:{ideal:960},height:{ideal:540},frameRate:{ideal:30},facingMode:{ideal:"user"}},
      audio:false
    });
    const release = () => {
      for (const track of media.getTracks()) track.stop();
      if (video.srcObject === media) video.srcObject = null;
    };
    if (signal.aborted) {
      release();
      return;
    }
    signal.addEventListener("abort",release,{once:true});
    const track = media.getVideoTracks()[0];
    if (!track || track.readyState === "ended") throw new DOMException("Camera is unavailable","NotFoundError");
    track.addEventListener("ended",onEnded,{once:true,signal});
    onConnecting();
    video.srcObject = media;
    await playPreview(video,signal);
  }

  function errorMessage(error) {
    const inFrame = window.top !== window;
    if (error.message === "camera-policy" || (inFrame && error.name === "NotAllowedError")) {
      return "当前嵌入窗口未开放摄像头。请用 Edge 或 Chrome 打开同一网址后重试。";
    }
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "摄像头权限未开启。请在浏览器地址栏允许摄像头后重试。若没有弹窗，可用 Edge 或 Chrome 打开同一网址。";
    }
    if (error.name === "NotFoundError") return "未找到摄像头。请连接或启用摄像头后重试。";
    if (error.name === "NotReadableError" || error.name === "AbortError") return "摄像头无法启动。请关闭其他正在使用摄像头的应用后重试。";
    if (error.message === "insecure-camera") return "请使用在线网址或项目的本地启动脚本打开摄像头。";
    if (error.message === "camera-unsupported") return "当前浏览器不支持摄像头访问。请用 Edge 或 Chrome 打开同一网址。";
    if (error.message === "preview-timeout" || error.message === "preview-failed") return "摄像头已授权，但未能显示画面。请重新开启摄像头。";
    return "无法打开摄像头。请重试，或换用 Edge 或 Chrome。";
  }

  return {open,errorMessage};
})();
