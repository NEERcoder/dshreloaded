import { FilesetResolver, FaceLandmarker } from "@mediapipe/tasks-vision";
let model;
self.onmessage = async ({ data: frame }) => {
  try {
    if (!model) {
      const files = await FilesetResolver.forVisionTasks("/exam-model");
      model = await FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/exam-model/face_landmarker.task" },
        numFaces: 2,
        runningMode: "VIDEO",
      });
      postMessage("ready");
      return;
    }
    const faces = model.detectForVideo(frame, performance.now()).faceLandmarks;
    let result = "ok";
    if (!faces.length) result = "missing";
    else if (faces.length > 1) result = "multiple";
    else {
      const f = faces[0],
        ratio = (i, l, r) => (f[i].x - f[l].x) / (f[r].x - f[l].x);
      if (
        Math.abs(ratio(1, 234, 454) - 0.5) > 0.23 ||
        f[1].y > f[152].y - 0.17 * (f[152].y - f[10].y)
      )
        result = "movement";
      else if (f[468] && Math.abs(ratio(468, 33, 133) - 0.5) > 0.28)
        result = "gaze";
    }
    postMessage(result);
  } catch {
    postMessage("error");
  } finally {
    frame?.close?.();
  }
};
