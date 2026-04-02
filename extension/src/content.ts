type Action = "pause" | "play" | "rewind" | "mute" | "unmute";
type Platform = "youtube" | "netflix" | "default";

let evtSource: EventSource | null = null;

function getVideo(): HTMLVideoElement | null {
  return document.querySelector<HTMLVideoElement>("video");
}

function getPlatform(): Platform {
  const host = window.location.hostname;
  if (host.includes("youtube.com")) return "youtube";
  if (host.includes("netflix.com")) return "netflix";
  return "default";
}

function simulateKey(key: string): void {
  const target = document.activeElement || document.body;
  ["keydown", "keyup"].forEach((type) => {
    target.dispatchEvent(
      new KeyboardEvent(type, {
        key,
        code: key === " " ? "Space" : `Key${key.toUpperCase()}`,
        keyCode: key === " " ? 32 : key.charCodeAt(0),
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}

function handleAction(action: Action): void {
  const video = getVideo();
  if (!video) {
    console.warn("[Remote] No video found on page");
    return;
  }

  const platform = getPlatform();
  console.log(`[Remote] Action: ${action} on ${platform}`);

  switch (action) {
    case "pause":
      if (platform === "youtube") {
        simulateKey("k");
      } else {
        simulateKey(" ");
        video.pause();
      }
      showNotification("Paused");
      break;

    case "play":
      if (platform === "youtube") {
        simulateKey("k");
      } else {
        simulateKey(" ");
        video.play();
      }
      showNotification("Playing");
      break;

    case "rewind":
      if (platform === "youtube") {
        simulateKey("j");
      } else if (platform === "netflix") {
        const player =
          document.querySelector<HTMLElement>(".watch-video--player-view") ||
          document.querySelector<HTMLElement>(".NFPlayer") ||
          document.body;
        ["keydown", "keyup"].forEach((type) => {
          player.dispatchEvent(
            new KeyboardEvent(type, {
              key: "ArrowLeft",
              code: "ArrowLeft",
              keyCode: 37,
              bubbles: true,
              cancelable: true,
            }),
          );
        });
        video.currentTime = Math.max(0, video.currentTime - 10);
      } else {
        simulateKey("ArrowLeft");
        video.currentTime = Math.max(0, video.currentTime - 10);
      }
      showNotification("Rewind 10s");
      break;

    case "mute":
      simulateKey("m");
      video.muted = true;
      showNotification("Muted");
      break;

    case "unmute":
      simulateKey("m");
      video.muted = false;
      showNotification("Unmuted");
      break;

    default:
      console.warn(`[Remote] Unknown action: ${action}`);
  }
}

function showNotification(text: string): void {
  const existing = document.getElementById("remote-notif");
  if (existing) existing.remove();

  const notif = document.createElement("div");
  notif.id = "remote-notif";
  notif.textContent = text;

  Object.assign(notif.style, {
    position: "fixed",
    top: "20px",
    right: "20px",
    background: "rgba(0, 0, 0, 0.8)",
    color: "white",
    padding: "12px 20px",
    borderRadius: "8px",
    fontSize: "18px",
    fontFamily: "sans-serif",
    zIndex: "999999",
    transition: "opacity 0.5s",
  });

  document.body.appendChild(notif);

  setTimeout(() => {
    notif.style.opacity = "0";
    setTimeout(() => notif.remove(), 500);
  }, 2000);
}

function isValidAction(action: string): action is Action {
  return ["pause", "play", "rewind", "mute", "unmute"].includes(action);
}

function connect(): void {
  console.log("[Remote] Connecting to FastAPI SSE...");
  evtSource = new EventSource("http://localhost:8000/events");

  evtSource.onopen = (): void => {
    console.log("[Remote]Connected to FastAPI");
  };

  evtSource.onmessage = (e: MessageEvent): void => {
    const action = e.data.trim();
    console.log(`[Remote] Received: ${action}`);

    if (isValidAction(action)) {
      handleAction(action);
    } else {
      console.warn(`[Remote] Unknown action: ${action}`);
    }
  };

  evtSource.onerror = (): void => {
    console.warn("[Remote] SSE connection lost, retrying in 3s...");
    evtSource?.close();
    setTimeout(connect, 3000);
  };
}

connect();
