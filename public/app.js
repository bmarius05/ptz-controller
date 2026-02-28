// --- AUTHENTICATION ---
const loginOverlay = document.getElementById("login-overlay");
const pinInput = document.getElementById("pin-input");
const loginBtn = document.getElementById("login-btn");
const loginError = document.getElementById("login-error");
const rememberMe = document.getElementById("remember-me");

let socket;

async function attemptLogin(pin, isAuto = false) {
    try {
        const res = await fetch("/api/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pin })
        });
        const data = await res.json();
        if (data.success) {
            if (rememberMe.checked) {
                localStorage.setItem("visca_pin", pin);
            } else {
                localStorage.removeItem("visca_pin");
            }
            startApp(data.token);
        } else if (!isAuto) {
            loginError.style.display = "block";
            pinInput.value = "";
        }
    } catch (e) {
        console.error("Login error:", e);
    }
}

loginBtn.onclick = () => attemptLogin(pinInput.value);
pinInput.onkeypress = (e) => { if (e.key === "Enter") attemptLogin(pinInput.value); };

// Auto-login if PIN is saved
const savedPin = localStorage.getItem("visca_pin");
if (savedPin) {
    rememberMe.checked = true;
    attemptLogin(savedPin, true);
}

function startApp(token) {
    loginOverlay.style.display = "none";
    document.body.classList.remove("not-authenticated");
    
    socket = io({
        auth: { token }
    });

    setupSocketEvents();
}

// --- APP LOGIC ---

const joystick = document.getElementById("joystick");
const stick = document.getElementById("stick");
const speedLimit = document.getElementById("speedLimit");
const cameraSelect = document.getElementById("cameraSelect");
const modeSelect = document.getElementById("modeSelect");
const controllerSelect = document.getElementById("controllerSelect");
const atemProgram = document.getElementById("atem-program");
const atemPreview = document.getElementById("atem-preview");
const atemCut = document.getElementById("atem-cut");
const atemAuto = document.getElementById("atem-auto");
const zoomSlider = document.getElementById("zoom-slider");
const speedValue = document.getElementById("speedValue");
const presetContainer = document.getElementById("presetButtons");
const gamepadInfo = document.getElementById("gamepadInfo");

let active = false;
let activeTouchId = null;
let joystickSize = 300;
let stickSize = 80;
let radius = joystickSize / 2;

let camerasData = [];
let gamepadConfig = null;
let currentMode = "tablet";
let lastAtemState = { programId: 0, previewId: 0 };

function setupSocketEvents() {
    socket.on("cameraList", cams => {
        camerasData = cams;
        cameraSelect.innerHTML = "";
        cams.forEach(cam => {
            const opt = document.createElement("option");
            opt.value = cam.name;
            opt.textContent = cam.name;
            cameraSelect.appendChild(opt);
        });
        updatePresets(cams[0].name);
        updatePanelStatus();
    });

    socket.on("gamepadConfig", config => {
        gamepadConfig = config;
        renderGamepadMappings();
    });

    socket.on("atemState", (state) => {
        lastAtemState = state;
        atemProgram.textContent = state.program || "---";
        atemPreview.textContent = state.preview || "---";
        
        if(state.programId > 0) atemProgram.classList.add("active");
        else atemProgram.classList.remove("active");
        
        if(state.previewId > 0) atemPreview.classList.add("active");
        else atemPreview.classList.remove("active");

        updatePanelStatus();
    });
}

// --- MODE HANDLING ---

modeSelect.onchange = () => {
    currentMode = modeSelect.value;
    document.body.className = `mode-${currentMode}`;
    
    if (currentMode === "pc") {
        joystickSize = 400; stickSize = 100;
    } else {
        joystickSize = 300; stickSize = 80;
    }
    
    // Check if we are on small screen for responsive sizing
    if (window.innerWidth < 700 && currentMode !== "pc") {
        joystickSize = 200; stickSize = 60;
    }

    radius = joystickSize / 2;
    resetStick();

    gamepadInfo.style.display = currentMode === "gamepad" ? "block" : "none";
    controllerSelect.style.display = currentMode === "gamepad" ? "block" : "none";
    presetContainer.style.display = currentMode === "gamepad" ? "none" : "grid";
    
    if (currentMode === "gamepad") renderGamepadMappings();
};

// Initial call to set sizes correctly
modeSelect.onchange();

controllerSelect.onchange = () => renderGamepadMappings();

function renderGamepadMappings() {
    if (!gamepadConfig) return;
    
    const layout = gamepadConfig.layouts[controllerSelect.value];
    
    // Reset all nodes
    document.querySelectorAll(".controller-node").forEach(node => {
        const labelSpan = node.querySelector(".node-label");
        const id = node.id.split("-")[1];
        
        // Update label name (PS/Xbox)
        if (layout[id]) {
            labelSpan.textContent = layout[id];
        }

        // Keep core functionality for sticks
        if (id === "ls" || id === "rs") return;
        
        // Update action name
        const mapping = gamepadConfig.mappings[id];
        if (mapping) {
            node.innerHTML = `<span class="node-label">${layout[id]}</span>${mapping.label}`;
            node.classList.add("active");
        } else {
            node.innerHTML = `<span class="node-label">${layout[id] || "---"}</span>---`;
            node.classList.remove("active");
        }
    });
}

// --- PTZ & SEND ---

let lastSent = 0;
const SEND_INTERVAL = 40; // ~25Hz
let lastX = 0;
let lastY = 0;

function send(x, y, force = false) {
    if (!socket) return;
    if (!force && Math.abs(x - lastX) < 0.02 && Math.abs(y - lastY) < 0.02) return;
    lastX = x; lastY = y;
    const now = Date.now();
    if (!force && now - lastSent < SEND_INTERVAL) return;
    lastSent = now;
    socket.emit("joystick", { x, y, limit: parseInt(speedLimit.value) / 24 });
}

let lastZoomDir = "stop";
let lastZoomSpeed = 0;
let lastZoomSentTime = 0;

function sendZoom(direction, speed = 0, force = false) {
    if (!socket) return;
    if (!force && direction === lastZoomDir && speed === lastZoomSpeed && (Date.now() - lastZoomSentTime < SEND_INTERVAL)) return;
    
    lastZoomDir = direction;
    lastZoomSpeed = speed;
    lastZoomSentTime = Date.now();
    socket.emit("zoom", direction, speed);
}

function resetStick() {
    stick.style.left = (radius - stickSize / 2) + "px";
    stick.style.top = (radius - stickSize / 2) + "px";
}

// --- JOYSTICK LOGIC ---

function move(e){
    if(!active || currentMode === "gamepad") return;
    
    let targetX, targetY;
    if (e.touches) {
        let touch = null;
        for (let i = 0; i < e.touches.length; i++) {
            if (e.touches[i].identifier === activeTouchId) {
                touch = e.touches[i];
                break;
            }
        }
        if (!touch) return;
        targetX = touch.clientX;
        targetY = touch.clientY;
    } else {
        targetX = e.clientX;
        targetY = e.clientY;
    }

    const rect = joystick.getBoundingClientRect();
    const cx = rect.left + radius;
    const cy = rect.top + radius;
    const mx = targetX - cx;
    const my = targetY - cy;
    const dist = Math.min(Math.sqrt(mx*mx + my*my), radius);
    const angle = Math.atan2(my,mx);
    const dx = Math.cos(angle)*dist;
    const dy = Math.sin(angle)*dist;
    stick.style.left = (dx + radius - stickSize / 2) + "px";
    stick.style.top = (dy + radius - stickSize / 2) + "px";
    send(dx/radius, dy/radius);
}

joystick.onmousedown = (e) => { 
    active = true; 
    activeTouchId = null; 
    move(e); 
};
joystick.ontouchstart = (e) => { 
    e.preventDefault(); 
    if (active) return;
    const touch = e.changedTouches[0];
    activeTouchId = touch.identifier;
    active = true; 
    move(e); 
};

const endMove = (e) => {
    if(!active) return;

    if (e && e.type.startsWith("touch")) {
        let found = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === activeTouchId) {
                found = true;
                break;
            }
        }
        if (!found) return; // ignore other touches ending
    }

    active = false;
    activeTouchId = null;
    resetStick();
    send(0,0, true);
    setTimeout(() => send(0,0, true), 50);
};

document.onmouseup = endMove;
document.ontouchend = endMove;
document.onmousemove = move;
document.ontouchmove = (e) => { if(active) e.preventDefault(); move(e); };

// --- GAMEPAD LOOP ---

let lastButtons = [];
let lastZoomSent = 0;

function gamepadLoop(){
    if (!socket) {
        requestAnimationFrame(gamepadLoop);
        return;
    }
    const gp = navigator.getGamepads()[0];
    if(gp && gamepadConfig){
        // Left Stick: Pan/Tilt
        const lx = gp.axes[gamepadConfig.axes.leftStick.x];
        const ly = gp.axes[gamepadConfig.axes.leftStick.y];
        
        // Visual feedback on sticks
        const dotLS = document.getElementById("dot-ls");
        const dotRS = document.getElementById("dot-rs");
        if(dotLS) dotLS.style.transform = `translate(${lx * 15}px, ${ly * 15}px)`;

        if (Math.abs(lx) > 0.1 || Math.abs(ly) > 0.1) {
            send(lx, ly);
            // Main stick feedback
            stick.style.left = (lx * radius + radius - stickSize / 2) + "px";
            stick.style.top = (ly * radius + radius - stickSize / 2) + "px";
        } else if (Math.abs(lastX) > 0.1 || Math.abs(lastY) > 0.1) {
            send(0,0, true);
            resetStick();
        }

        // Right Stick: Zoom
        const rx = gp.axes[gamepadConfig.axes.rightStick.x] || 0;
        const ry = gp.axes[gamepadConfig.axes.rightStick.y];
        if(dotRS) dotRS.style.transform = `translate(${rx * 15}px, ${ry * 15}px)`;

        if (Math.abs(ry) > 0.2) {
            const direction = ry > 0 ? "out" : "in";
            const speed = Math.min(7, Math.round(Math.abs(ry) * 7));
            sendZoom(direction, speed);
            lastZoomSent = Date.now();
        } else if (Date.now() - lastZoomSent < 200 && lastZoomDir !== "stop") {
            sendZoom("stop", 0, true);
            lastZoomSent = 0;
        }

        // Buttons
        gp.buttons.forEach((btn, i) => {
            const node = document.getElementById(`node-${i}`);
            if (node) {
                if (i === 6 || i === 7) { // L2 / R2 Triggers
                    const val = Math.round(btn.value * 100);
                    node.style.background = `linear-gradient(to top, rgba(0, 170, 255, 0.4) ${val}%, #222 ${val}%)`;
                    node.style.borderColor = btn.pressed ? "#00aaff" : "#444";
                } else if (btn.pressed) {
                    node.style.background = "#00aaff";
                    node.style.color = "#fff";
                } else {
                    node.style.background = "";
                    node.style.color = "";
                }
            }

            if (btn.pressed) {
                if(!lastButtons[i]) {
                    const m = gamepadConfig.mappings[i];
                    if (m) handleGamepadAction(m);
                }
            }
            lastButtons[i] = btn.pressed;
        });
    }
    requestAnimationFrame(gamepadLoop);
}

function handleGamepadAction(m) {
    if (m.action === "presetRecall") socket.emit("presetRecall", m.param);
    if (m.action === "atemCut") socket.emit("atemCut");
    if (m.action === "atemFade") socket.emit("atemAuto");
    if (m.action === "selectCameraByIndex") {
        if (cameraSelect.options[m.param]) {
            cameraSelect.selectedIndex = m.param;
            cameraSelect.onchange();
        }
    }
}
gamepadLoop();

// --- UI UTILS ---

function updatePresets(cameraName) {
    const cam = camerasData.find(c => c.name === cameraName);
    if (!cam) return;
    presetContainer.innerHTML = "";
    for (let i = 0; i < 9; i++) {
        const preset = cam.presets?.[i] || { n: i + 1, label: `Preset ${i + 1}` };
        const btn = document.createElement("button");
        btn.textContent = preset.label;
        btn.onpointerdown = () => { if(socket) socket.emit("presetRecall", preset.n); };
        presetContainer.appendChild(btn);
    }
}

cameraSelect.onchange = () => {
    if(socket) socket.emit("selectCamera", cameraSelect.value);
    updatePresets(cameraSelect.value);
    updatePanelStatus();
};

speedLimit.oninput = () => { speedValue.textContent = speedLimit.value; };

function updatePanelStatus() {
    const activeCam = camerasData.find(c => c.name === cameraSelect.value);
    const panel = document.querySelector(".panel");
    panel.classList.remove("live", "preview");
    if (activeCam) {
        if (activeCam.atemId === lastAtemState.programId) panel.classList.add("live");
        else if (activeCam.atemId === lastAtemState.previewId) panel.classList.add("preview");
    }
}

atemCut.onpointerdown = () => { if(socket) socket.emit("atemCut"); };
atemAuto.onpointerdown = () => { if(socket) socket.emit("atemAuto"); };

zoomSlider.oninput = () => {
    const v = parseInt(zoomSlider.value);
    if(v > 0) sendZoom("in", v);
    else if(v < 0) sendZoom("out", Math.abs(v));
    else sendZoom("stop");
};

const resetZoom = () => {
    zoomSlider.value = 0;
    sendZoom("stop", 0, true);
    setTimeout(() => sendZoom("stop", 0, true), 50);
};
resetStick();
zoomSlider.onmouseup = resetZoom;
zoomSlider.ontouchend = resetZoom;
