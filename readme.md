# VISCA PRO Controller - Documentation

A professional web-based PTZ camera controller with ATEM Switcher integration and Gamepad support.

## 🚀 Quick Start

1. **Start the server:** `node server.js`
2. **Access the interface:** Open a browser and go to `http://localhost:3000` (or `http://[YOUR_IP]:3000` from any device on your network).
3. **Select a Camera:** Use the dropdown at the top to select the camera you want to control.

---

## 🎮 Operating Modes

The controller features three specialized modes optimized for different workflows:

### 1. Tablet Mode (Default)
*   **Best for:** iPads, Android Tablets, or Touchscreens.
*   **Features:** Large touch-friendly joystick and big preset buttons.
*   **Zoom:** Vertical slider that automatically returns to 0 (stop) when released.

### 2. PC Mode
*   **Best for:** Mouse and keyboard use on a computer.
*   **Features:** Expanded UI layout with a larger joystick for high-precision movement.

### 3. Gamepad Mode
*   **Best for:** PlayStation or Xbox controllers.
*   **Features:** 
    *   **Visual Mapping:** A graphical representation of the controller shows exactly what each button does.
    *   **Layout Switcher:** Toggle between **PS** (Cross/Triangle/L1) and **Xbox** (A/Y/LB) labels.
    *   **Dual Stick Control:** Left Stick for Pan/Tilt, Right Stick for progressive Zoom.
    *   **Visual Feedback:** On-screen joystick dots move in real-time with your physical sticks.

---

## 🕹️ Gamepad Configuration (`gamepad.json`)

You can customize the gamepad behavior by editing `gamepad.json`.

### Available Button Actions:
| Action | Description | Parameter (`param`) |
| :--- | :--- | :--- |
| `presetRecall` | Recalls a saved camera position. | Number (1-255) |
| `atemCut` | Executes an instant CUT on ATEM. | - |
| `atemFade` | Executes an AUTO transition (Fade). | - |
| `selectCameraByIndex` | Switches controlled camera by its list position. | Index (0, 1, 2...) |
| `selectNextCamera` | Cycles to the next camera in your list. | - |
| `zoom` | Executes zoom at fixed speed. | "in" or "out" |
| `speedUp` | Increases the PTZ speed limit by 1. | - |
| `speedDown` | Decreases the PTZ speed limit by 1. | - |

---

## 🎥 Camera & Preset Setup (`cameras.json`)

Configure your cameras and give your presets human-readable names.

```json
{
  "name": "Camera Central",
  "ip": "192.168.20.4",
  "atemId": 5,
  "presets": [
    { "n": 1, "label": "Full Stage" },
    { "n": 2, "label": "Lectern" }
  ]
}
```
*   **Preset Recall:** Click/Tap a preset button.
*   **Preset Save:** **Right-Click** (PC) or **Long Press** (Tablet) a preset button to save the current position to that slot.

---

## 📺 ATEM Switcher Integration

*   **Tally Feedback:** The entire control panel changes color based on the ATEM state:
    *   🔴 **Red:** Controlled camera is LIVE (Program).
    *   🟢 **Green:** Controlled camera is in PREVIEW.
    *   ⚫ **Grey:** Camera is idle.
*   **Auto-Preview:** Selecting a camera on the controller automatically puts that camera into the ATEM's Preview bus.
*   **Live Labels:** The PGM and PVW boxes show the actual names of the sources configured in your ATEM.

---

## ⚙️ Technical Details

*   **PTZ Speed:** Supports 24 levels of precision.
*   **Protocol:** VISCA over UDP (Port 1259).
*   **Server:** Node.js + Express + Socket.io.
*   **Network:** Automatically listens on all interfaces (`0.0.0.0`) for easy network access.
