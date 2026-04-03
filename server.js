//test
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const ViscaCamera = require("./visca");
const camerasData = require("./cameras.json");
const gamepadConfig = require("./gamepad.json");
const { Atem } = require("atem-connection");
const fs = require("fs");

const AUTH_FILE = "./auth.json";
let authConfig = { pin: "0000" };
if (fs.existsSync(AUTH_FILE)) {
    try {
        authConfig = JSON.parse(fs.readFileSync(AUTH_FILE));
    } catch (e) {
        console.error("Error reading auth.json, resetting to default.");
    }
} else {
    fs.writeFileSync(AUTH_FILE, JSON.stringify(authConfig, null, 2));
}

const app = express();
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server);

// --- AUTH TOKEN ---
const SECRET_TOKEN = "visca-secret-token-" + Math.random().toString(36).substring(7);

app.post("/api/login", (req, res) => {
    const { pin } = req.body;
    if (pin === authConfig.pin) {
        res.json({ success: true, token: SECRET_TOKEN });
    } else {
        res.status(401).json({ success: false, message: "Invalid PIN" });
    }
});

// Middleware for Socket.io
io.use((socket, next) => {
    const token = socket.handshake.auth.token || socket.handshake.query.token;
    if (token === SECRET_TOKEN) {
        return next();
    }
    return next(new Error("Authentication error"));
});

// --- ATEM ---
const ATEM_IP = camerasData.atemIp || "192.168.20.92";
const atem = new Atem();
atem.on("info", console.log);
atem.on("error", console.error);
atem.connect(ATEM_IP);

function getAtemState() {
    try {
        if (!atem.state || !atem.state.video || !atem.state.video.mixEffects || !atem.state.video.mixEffects[0]) {
            console.log("ATEM State not ready yet...");
            return { program: "Connecting...", preview: "Connecting...", programId: 0, previewId: 0 };
        }
        
        const me = atem.state.video.mixEffects[0];
        const programId = me.programInput;
        const previewId = me.previewInput;
        
        let pName = `CAM ${programId}`;
        let vName = `CAM ${previewId}`;

        if (atem.state.inputs && atem.state.inputs[programId]) {
            pName = atem.state.inputs[programId].longName || atem.state.inputs[programId].shortName || pName;
        }
        if (atem.state.inputs && atem.state.inputs[previewId]) {
            vName = atem.state.inputs[previewId].longName || atem.state.inputs[previewId].shortName || vName;
        }
        
        const res = {
            program: pName,
            preview: vName,
            programId,
            previewId
        };
        return res;
    } catch (e) {
        console.error("Critical error in getAtemState:", e);
        return { program: "Error", preview: "Error", programId: 0, previewId: 0 };
    }
}

atem.on("connected", () => {
    console.log("Connected to ATEM");
    // Send state after a short delay to allow sync
    setTimeout(() => {
        io.emit("atemState", getAtemState());
    }, 2000);
});

atem.on("disconnected", () => {
    console.log("Disconnected from ATEM");
});

atem.on("stateChanged", () => {
    io.emit("atemState", getAtemState());
});

// Agresiv update: periodic emit just in case events are missed
setInterval(() => {
    if (atem.connected) {
        io.emit("atemState", getAtemState());
    }
}, 5000);


app.use(express.static("public"));

let cameras = {};

camerasData.cameras.forEach(cam => {
    cameras[cam.name] = new ViscaCamera(cam.ip);
    cameras[cam.name].atemId = cam.atemId;
});

io.on("connection", (socket) => {
    let socketActiveCamera = cameras[camerasData.cameras[0].name];

    socket.emit("cameraList", camerasData.cameras);
    socket.emit("gamepadConfig", gamepadConfig);
    socket.emit("atemState", getAtemState());

    socket.on("selectCamera", (name) => {
        socketActiveCamera = cameras[name];
        if(atem.connected && socketActiveCamera){
            atem.changePreviewInput(socketActiveCamera.atemId, 0);
        }
    });

    socket.on("joystick", (data) => {
        if (socketActiveCamera)
            socketActiveCamera.panTilt(data.x, data.y, data.limit);
    });

    socket.on("presetRecall", (n) => {
        socketActiveCamera?.presetRecall(n);
    });

    socket.on("presetSave", (n) => {
        socketActiveCamera?.presetSave(n);
    });

    socket.on("atemCut", () =>{
        atem.cut();
    });

    socket.on("atemAuto", () =>{
        atem.autoTransition();
    });

    socket.on("zoom", (direction, speed) => {
        if(!socketActiveCamera) return;
        if(direction === "in")
            socketActiveCamera.zoomIn(speed);
        else if(direction === "out")
            socketActiveCamera.zoomOut(speed);
        else
            socketActiveCamera.zoomStop();
    });

});

const os = require("os");

function getLocalIp() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === "IPv4" && !iface.internal) {
                return iface.address;
            }
        }
    }
    return "localhost";
}

server.listen(3000, "0.0.0.0", () => {
    const ip = getLocalIp();
    console.log(`VISCA PRO running on:`);
    console.log(`  Local:   http://localhost:3000`);
    console.log(`  Network: http://${ip}:3000`);
});

