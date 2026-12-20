const video = document.querySelector("#preview");
const guide = document.querySelector("#guide");
const placeholder = document.querySelector("#placeholder");
const toggle = document.querySelector("#toggle");
const rescan = document.querySelector("#rescan");
const result = document.querySelector("#result");
const status = document.querySelector("#status");
const firstCandidate = document.querySelector("#first-candidate");
const secondCandidate = document.querySelector("#second-candidate");
const diagnosticStatus = document.querySelector("#diagnostic-status");
const saveFrame = document.querySelector("#save-frame");
const canvas = document.createElement("canvas");
canvas.width = canvas.height = 224;
const context = canvas.getContext("2d");
const sceneCanvas = document.createElement("canvas");
sceneCanvas.width = sceneCanvas.height = 12;
const sceneContext = sceneCanvas.getContext("2d", { willReadFrequently: true });
const minScore = 0.65;
const intervalMs = 420;
const changeChecks = 3;

let session = null;

function show(title, description) {
  if (result.textContent !== title) result.textContent = title;
  if (status.textContent !== description) status.textContent = description;
}

function showDiagnostics(message, candidates = []) {
  const format = candidate => candidate
    ? `${candidate.label} · ${(candidate.score * 100).toFixed(1)}%`
    : "—";
  firstCandidate.textContent = format(candidates[0]);
  secondCandidate.textContent = format(candidates[1]);
  diagnosticStatus.textContent = message;
}

function downloadFrame() {
  const frame = session?.lastFrame;
  if (!frame) return;
  const url = URL.createObjectURL(frame);
  const link = document.createElement("a");
  link.href = url;
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  link.download = `fabric-frame-${timestamp}.jpg`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function stop() {
  if (!session) return;
  clearTimeout(session.timer);
  session.controller.abort();
  session.stream?.getTracks().forEach(track => track.stop());
  session = null;
  video.srcObject = null;
  placeholder.hidden = false;
  toggle.textContent = "카메라 시작";
  toggle.disabled = false;
  rescan.hidden = true;
  saveFrame.disabled = true;
  show("카메라 대기 중", "카메라를 켜면 소재 추정 결과가 여기에 표시됩니다.");
  showDiagnostics("카메라를 켜면 프레임별 모델 점수가 표시됩니다.");
}

function drawCrop(target, size) {
  const preview = video.getBoundingClientRect();
  const box = guide.getBoundingClientRect();
  const scale = Math.max(preview.width / video.videoWidth, preview.height / video.videoHeight);
  const side = box.width / scale;
  const x = (video.videoWidth - side) / 2;
  const y = (video.videoHeight - side) / 2;
  target.drawImage(video, x, y, side, side, 0, 0, size, size);
}

function frameBlob() {
  drawCrop(context, canvas.width);
  return new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.8));
}

function readScene(source) {
  if (source) {
    sceneContext.drawImage(source, 0, 0, sceneCanvas.width, sceneCanvas.height);
  } else {
    drawCrop(sceneContext, sceneCanvas.width);
  }
  return sceneContext.getImageData(0, 0, sceneCanvas.width, sceneCanvas.height).data;
}

function sceneDifference(first, second) {
  let total = 0;
  let changed = 0;
  for (let i = 0; i < first.length; i += 4) {
    const difference = (Math.abs(first[i] - second[i]) +
      Math.abs(first[i + 1] - second[i + 1]) +
      Math.abs(first[i + 2] - second[i + 2])) / 3;
    total += difference;
    if (difference >= 22) changed++;
  }
  const pixels = first.length / 4;
  return { mean: total / pixels, share: changed / pixels };
}

function checkSceneChange(active) {
  const scene = readScene();
  const fromLocked = sceneDifference(active.lockedScene, scene);
  if (fromLocked.mean < 24 || fromLocked.share < 0.45) {
    active.changedFrames = 0;
    active.pendingScene = null;
    return;
  }
  // Require the new view to settle before replacing the current result.
  const stable = active.pendingScene && sceneDifference(active.pendingScene, scene).mean <= 12;
  active.changedFrames = stable ? active.changedFrames + 1 : 1;
  active.pendingScene = scene;
  if (active.changedFrames >= changeChecks) clearResult(active);
}

async function scan(active) {
  if (session !== active) return;
  try {
    if (video.readyState >= 2 && video.clientWidth) {
      if (active.locked) {
        checkSceneChange(active);
        return;
      }
      const frame = await frameBlob();
      if (session !== active) return;
      if (!frame) throw new Error("frame");
      const response = await fetch("/api/predict", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: frame,
        signal: active.controller.signal,
      });
      if (response.status === 503) {
        if (session === active) {
          active.lastFrame = null;
          saveFrame.disabled = true;
          showDiagnostics("서버가 다른 프레임을 분석하고 있어요.");
        }
        return;
      }
      if (!response.ok) throw new Error("prediction");
      const prediction = await response.json();
      if (session !== active) return;
      active.lastFrame = frame;
      saveFrame.disabled = false;
      const label = prediction.score >= minScore ? prediction.label : null;
      active.matches = label && active.label === label ? active.matches + 1 : 1;
      active.label = label;
      const diagnostic = label
        ? `같은 소재가 기준을 넘은 횟수 ${Math.min(active.matches, 3)}/3`
        : `1순위 점수가 판별 기준 ${Math.round(minScore * 100)}% 미만`;
      showDiagnostics(diagnostic, prediction.candidates);
      if (label && active.matches >= 3) {
        active.lockedScene = readScene(canvas);
        active.locked = true;
        rescan.hidden = false;
        show(label + " 추정", "결과가 고정됐어요. 다른 옷으로 바뀌면 자동으로 다시 판별해요.");
      } else if (label) {
        show("소재 확인 중", "옷감을 사각형 안에 잠시 유지해 주세요.");
      } else {
        show("판별 어려움", "밝은 곳에서 원단으로 중앙 사각형을 채워 주세요. 흐릿하면 휴대폰을 조금 뒤로 빼 주세요.");
      }
    }
  } catch {
    if (session === active && !active.locked) {
      active.label = null;
      active.matches = 0;
      active.lastFrame = null;
      saveFrame.disabled = true;
      show("서버 연결을 확인해 주세요", "연결을 다시 시도하고 있습니다.");
      showDiagnostics("서버에서 프레임 결과를 받을 수 없어요.");
    }
  } finally {
    if (session === active) {
      active.timer = setTimeout(() => scan(active), intervalMs);
    }
  }
}

function clearResult(active) {
  active.locked = false;
  active.lockedScene = null;
  active.pendingScene = null;
  active.changedFrames = 0;
  active.label = null;
  active.matches = 0;
  active.lastFrame = null;
  rescan.hidden = true;
  saveFrame.disabled = true;
  show("소재 확인 중", "옷감을 사각형 안에 맞춰 주세요.");
  showDiagnostics("새 프레임을 분석하고 있어요.");
}

function restartScan() {
  const active = session;
  if (!active?.locked) return;
  clearTimeout(active.timer);
  clearResult(active);
  scan(active);
}

async function start() {
  if (!navigator.mediaDevices?.getUserMedia) {
    show("카메라를 열 수 없어요", "휴대폰에서는 HTTPS 주소로 열어 주세요.");
    showDiagnostics("카메라 연결이 필요해요.");
    return;
  }
  toggle.disabled = true;
  show("카메라 여는 중", "브라우저에서 카메라 사용을 허용해 주세요.");
  showDiagnostics("카메라 연결을 기다리는 중이에요.");
  const active = { controller: new AbortController(), stream: null, label: null, matches: 0, locked: false };
  session = active;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 960 } },
    });
    if (session !== active) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    active.stream = stream;
    video.srcObject = stream;
    await video.play();
    if (session !== active) return;
    placeholder.hidden = true;
    toggle.textContent = "카메라 끄기";
    toggle.disabled = false;
    show("소재 확인 중", "옷감을 사각형 안에 맞춰 주세요.");
    scan(active);
  } catch (error) {
    if (session !== active) return;
    stop();
    const message = error.name === "NotAllowedError"
      ? "브라우저 사이트 설정에서 카메라를 허용한 뒤 다시 시작해 주세요."
      : "다른 앱이 카메라를 사용 중인지 확인하고 다시 시도해 주세요.";
    show("카메라를 시작할 수 없어요", message);
  }
}

toggle.addEventListener("click", () => session ? stop() : start());
rescan.addEventListener("click", restartScan);
saveFrame.addEventListener("click", downloadFrame);
window.addEventListener("pagehide", stop);
