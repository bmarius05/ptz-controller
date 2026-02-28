const dgram = require("dgram");

class ViscaCamera {
    constructor(ip, port = 1259) {
        this.ip = ip;
        this.port = port;
        this.socket = dgram.createSocket("udp4");
    }

    sendCommand(command) {
        const buffer = Buffer.from(command);
        this.socket.send(buffer, 0, buffer.length, this.port, this.ip);
    }

    // === PTZ COMMANDS ===

    panTilt(x, y, limit = 1) {

        const PAN_MAX  = 0x18; // 24
        const TILT_MAX = 0x18; // Some cameras support 24 for tilt too, using 24 as per request

        // limit is now 1-24 / 24, x/y are 0-1
        const panSpeed  = Math.min(Math.round(Math.abs(x) * PAN_MAX  * limit), PAN_MAX);
        const tiltSpeed = Math.min(Math.round(Math.abs(y) * TILT_MAX * limit), TILT_MAX);

        let dirX = 0x03;
        let dirY = 0x03;

        if (x < -0.05) dirX = 0x01;   // left
        if (x > 0.05) dirX = 0x02;   // right

        if (y < -0.05) dirY = 0x01;   // up
        if (y > 0.05) dirY = 0x02;   // down

        // dacă e complet centru → stop
        if (panSpeed === 0 && tiltSpeed === 0)
            return this.stop();

        const cmd = [
            0x81, 0x01, 0x06, 0x01,
            panSpeed,
            tiltSpeed,
            dirX,
            dirY,
            0xFF
        ];

        this.sendCommand(cmd);
    }

    presetRecall(n) {
        const cmd = [0x81, 0x01, 0x04, 0x3F, 0x02, n, 0xFF];
        this.sendCommand(cmd);
    }

    presetSave(n) {
        const cmd = [0x81, 0x01, 0x04, 0x3F, 0x01, n, 0xFF];
        this.sendCommand(cmd);
    }



    stop() {
        const cmd = [
            0x81, 0x01, 0x06, 0x01,
            0x00, 0x00,
            0x03, 0x03,
            0xFF
        ];
        this.sendCommand(cmd);
    }

    zoomIn(speed = 0x02) {
        const cmd = [
            0x81, 0x01, 0x04, 0x07,
            0x20 | speed,
            0xFF
        ];
        this.sendCommand(cmd);
    }

    zoomOut(speed = 0x02) {
        const cmd = [
            0x81, 0x01, 0x04, 0x07,
            0x30 | speed,
            0xFF
        ];
        this.sendCommand(cmd);
    }

    zoomStop() {
        const cmd = [0x81, 0x01, 0x04, 0x07, 0x00, 0xFF];
        this.sendCommand(cmd);
    }
}

module.exports = ViscaCamera;
