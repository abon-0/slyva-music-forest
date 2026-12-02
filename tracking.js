/* Frame capture, hand assignment and the transparent overlay above the live video. */
const StudioTracking = (() => {
  const bones = [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]];
  const colors = { strike:"#f1bb9c", pitch:"#d6ebad" };

  function create() {
    const frame = document.createElement("canvas");
    const capture = frame.getContext("2d", { alpha:false });
    let history = {};

    function captureFrame(video) {
      const factor = Math.min(1, 800 / video.videoWidth, 800 / video.videoHeight);
      const width = Math.max(1, Math.round(video.videoWidth * factor));
      const height = Math.max(1, Math.round(video.videoHeight * factor));
      if (frame.width !== width || frame.height !== height) {
        frame.width = width;
        frame.height = height;
      }
      capture.drawImage(video, 0, 0, width, height);
      return frame;
    }

    function identify(result, now) {
      const categories = result?.handedness?.length ? result.handedness : result?.handednesses;
      const candidates = (result?.landmarks ?? []).slice(0, 2).map((points, i) => ({
        points, label:categories?.[i]?.[0]?.categoryName?.toLowerCase(), world:result?.worldLandmarks?.[i],
      })).filter(hand => hand.points?.length === 21);
      let left = candidates.find(hand => hand.label === "left");
      let right = candidates.find(hand => hand.label === "right");
      const distance = (hand, previous) =>
        Math.hypot(hand.points[9].x - previous.x, hand.points[9].y - previous.y);
      const recentDistance = (hand, side) => {
        const previous = history[side];
        return previous && now - previous.time < 250 ? distance(hand, previous) : 0;
      };

      if (candidates.length === 2 && (!left || !right)) {
        // Unmirrored camera frames normally show the player's right hand on the left.
        const [a, b] = [...candidates].sort((one, two) => one.points[9].x - two.points[9].x);
        const crossed = recentDistance(a, "left") + recentDistance(b, "right") <
          recentDistance(b, "left") + recentDistance(a, "right");
        [left, right] = crossed ? [a, b] : [b, a];
      } else if (left && right && now - history.left?.time < 220 && now - history.right?.time < 220) {
        const reported = distance(left, history.left) + distance(right, history.right);
        const tracked = distance(right, history.left) + distance(left, history.right);
        if (tracked + .14 < reported) [left, right] = [right, left];
      }
      if (left) history.left = { ...left.points[9], time:now };
      if (right) history.right = { ...right.points[9], time:now };
      return {
        left, right,
        visible:candidates.map(hand => ({
          points:hand.points, side:hand === left ? "left" : hand === right ? "right" : "",
        })),
      };
    }
    return { captureFrame, identify, reset:() => { history = {}; } };
  }

  function draw(canvas, landmarks, source, showGroups = false) {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const density = Math.min(devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const sourceWidth = source?.videoWidth ?? source?.width;
    const sourceHeight = source?.videoHeight ?? source?.height;
    const scale = sourceWidth && sourceHeight ? Math.min(width / sourceWidth, height / sourceHeight) : 0;
    const imageWidth = scale ? sourceWidth * scale : width;
    const imageHeight = scale ? sourceHeight * scale : height;
    const left = (width - imageWidth) / 2, top = (height - imageHeight) / 2;
    if (showGroups && scale) {
      const boundary = top + imageHeight * .52;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(left, boundary);
      ctx.lineTo(left + imageWidth, boundary);
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "#172318";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.strokeStyle = "#efd4a4";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = "600 10px sans-serif";
      ctx.textAlign = "right";
      ctx.lineWidth = 3;
      ctx.setLineDash([]);
      ctx.strokeStyle = "#172318";
      ctx.fillStyle = "#f8edce";
      const edge = left + imageWidth - 8;
      ctx.strokeText("G4–C5", edge, boundary - 7);
      ctx.fillText("G4–C5", edge, boundary - 7);
      ctx.strokeText("C4–F4", edge, boundary + 15);
      ctx.fillText("C4–F4", edge, boundary + 15);
      ctx.restore();
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const { points, role } of landmarks) {
      const color = colors[role] ?? "#f6efdb";
      const display = points.map(point => [left + (1 - point.x) * imageWidth, top + point.y * imageHeight]);
      for (const chain of bones) {
        ctx.beginPath();
        chain.forEach((i, j) => j ? ctx.lineTo(...display[i]) : ctx.moveTo(...display[i]));
        ctx.strokeStyle = "#18231a";
        ctx.lineWidth = 4.5;
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = color;
      for (const [x, y] of display) {
        ctx.beginPath();
        ctx.arc(x, y, 2.35, 0, Math.PI * 2);
        ctx.fill();
      }
      if (role) {
        const x = Math.max(3, Math.min(width - 29, display[0][0] - 11));
        const y = Math.max(12, Math.min(height - 4, display[0][1] + 13));
        ctx.font = "600 11px sans-serif";
        ctx.strokeStyle = "#18231a";
        ctx.lineWidth = 3;
        const label = role === "pitch" ? "选音" : "击发";
        ctx.strokeText(label, x, y);
        ctx.fillText(label, x, y);
      }
    }
  }
  return { create, draw };
})();
