# Improvement Plan: Smooth Movement & Advanced Control

This document outlines the strategy for implementing fluid, precise camera control, eliminating jitter and rigid linear behavior.

## 1. Exponential Speed Curve (Logarithmic/Exponential Mapping)
Currently, joystick values are transmitted linearly. We propose switching to an x² or x³ curve.
*   **Why:** Provides much higher resolution in the center zone for ultra-slow, cinematic panning.
*   **Implementation:** Modify the `send()` function in `app.js` to process input: `final_x = Math.sign(x) * Math.pow(Math.abs(x), 2)`.

## 2. Input Filtering (Exponential Moving Average - EMA)
Implementation of a low-pass filter to eliminate "jitter" (vibrations) from the touch screen or gamepad sticks.
*   **Why:** Ensures smooth transitions between directions and speeds, eliminating micro-stutters caused by network or sensors.
*   **Algorithm:** `sent_value = (new_value * alpha) + (previous_value * (1 - alpha))`, where `alpha` is between 0.6 and 0.8.

## 3. Optimized Circular Deadzone
Replacing simple threshold checks with a true circular deadzone.
*   **Why:** Prevents accidental movement on one axis when only moving on the other (e.g., pan without accidental tilt).
*   **Implementation:** Calculate distance from center (`sqrt(x²+y²)`) and ignore values below a minimum threshold (e.g., 0.1).

## 4. Speed Ramping (Software Inertia)
Simulating physical mass for camera movement (acceleration and deceleration).
*   **Why:** Stops the camera gradually, avoiding the visual "shock" of an abrupt stop.
*   **Implementation:** A ramp-up/ramp-down function on the server in `visca.js` that adjusts the speed toward the target value over 100-150ms.

## 5. Sending Interval Synchronization (Network Jitter Buffer)
Dynamic adjustment of the `SEND_INTERVAL` based on detected network latency.
*   **Why:** Prevents UDP packet buildup in the camera's buffer, which causes control "lag" or delayed execution.

## 6. Latency Reduction
Optimizing the data flow to ensure "instant" camera control.
*   **Why:** Significantly improves the operator experience by eliminating the lag between physical joystick movement and camera reaction.
*   **Implementation Strategies:**
    *   **Binary Communication via Socket.io:** Instead of JSON objects `{x, y, limit}`, sending data as `Int8Array` or `Float32Array`. This reduces parsing time and network packet size.
    *   **Adjusting SEND_INTERVAL:** Experimenting with lower values (e.g., 20ms - 30ms) to increase the command refresh rate, provided the camera's processor can handle the stream without creating a buffer backlog.
    *   **Critical Command Prioritization:** "Stop" or "Preset Recall" commands should bypass any throttling or wait intervals, being sent immediately.
    *   **Node.js Event Loop Optimization:** Using `setImmediate()` or worker threads for VISCA command processing, ensuring the HTTP server doesn't block UDP packet transmission.
    *   **WebTransport (WebSocket Alternative):** Utilizing the WebTransport protocol (based on HTTP/3 QUIC) to benefit from multiplexing without head-of-line blocking, ideal for real-time data streams.
