'use client';

import { useEffect, useRef, useState } from 'react';
import type { RoomConfig } from '@/lib/types';
import {
  Room3DRenderer,
  type RoomCameraState,
} from '@/lib/webglRoom3d';

interface Room3DViewerProps {
  room: RoomConfig;
  compact?: boolean;
  enableWheelZoom?: boolean;
}

function getDefaultCamera(room: RoomConfig): RoomCameraState {
  return {
    yaw: 0.55,
    pitch: 0.42,
    distance: room.id === 'nebula' ? 7.2 : 5.1,
  };
}

function clampPitch(pitch: number): number {
  return Math.max(-1.38, Math.min(1.38, pitch));
}

function clampDistance(dist: number): number {
  return Math.max(0.45, Math.min(11.5, dist));
}

export function Room3DViewer({
  room,
  compact = false,
  enableWheelZoom = false,
}: Room3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<Room3DRenderer | null>(null);

  const camRef = useRef<RoomCameraState>(getDefaultCamera(room));
  const velRef = useRef({ yaw: 0, pitch: 0 });
  const dragRef = useRef<{ active: boolean; x: number; y: number; pointerId: number }>({
    active: false,
    x: 0,
    y: 0,
    pointerId: -1,
  });
  const holdRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });

  const [autoRotate, setAutoRotate] = useState(true);
  const autoRotateRef = useRef(true);
  const roomRef = useRef<RoomConfig>(room);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    roomRef.current = room;
    camRef.current = getDefaultCamera(room);
    velRef.current = { yaw: 0, pitch: 0 };
    if (rendererRef.current) {
      rendererRef.current.setRoom(room.id);
    }
  }, [room]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = containerRef.current;
    if (!canvas || !wrap) return;

    let renderer: Room3DRenderer;
    try {
      renderer = new Room3DRenderer(canvas);
      renderer.setRoom(roomRef.current.id);
      rendererRef.current = renderer;
    } catch {
      setWebglError(true);
      return;
    }

    const syncSize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(wrap);

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const cam = camRef.current;

      if (!dragRef.current.active) {
        if (holdRef.current.yaw !== 0 || holdRef.current.pitch !== 0) {
          cam.yaw += holdRef.current.yaw * dt * 1.8;
          cam.pitch = clampPitch(cam.pitch + holdRef.current.pitch * dt * 1.4);
        } else if (Math.abs(velRef.current.yaw) > 0.0005 || Math.abs(velRef.current.pitch) > 0.0005) {
          cam.yaw += velRef.current.yaw;
          cam.pitch = clampPitch(cam.pitch + velRef.current.pitch);
          velRef.current.yaw *= 0.9;
          velRef.current.pitch *= 0.9;
        } else if (autoRotateRef.current) {
          cam.yaw += dt * 0.28;
        }
      }

      const isDark = document.documentElement.dataset.theme === 'dark';
      renderer.render(cam, isDark);
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  function applyDelta(dx: number, dy: number) {
    const cam = camRef.current;
    const sens = compact ? 0.0085 : 0.0065;
    const dYaw = -dx * sens;
    const dPitch = dy * sens;
    cam.yaw += dYaw;
    cam.pitch = clampPitch(cam.pitch + dPitch);
    velRef.current = { yaw: dYaw * 0.35, pitch: dPitch * 0.35 };
  }

  function stepRotate(dYaw: number, dPitch: number) {
    setAutoRotate(false);
    const cam = camRef.current;
    cam.yaw += dYaw;
    cam.pitch = clampPitch(cam.pitch + dPitch);
  }

  function stepZoom(delta: number) {
    camRef.current.distance = clampDistance(camRef.current.distance + delta);
  }

  function resetView() {
    camRef.current = getDefaultCamera(room);
    velRef.current = { yaw: 0, pitch: 0 };
    setAutoRotate(true);
  }

  return (
    <div
      ref={containerRef}
      className={`room-3d-stage ${compact ? 'compact' : 'full'}`}
      tabIndex={0}
      aria-label={`${room.name} interactive 360 degree room view. Drag or use arrow keys to rotate up, down, left, and right.`}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          e.preventDefault();
          stepRotate(0.18, 0);
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          e.preventDefault();
          stepRotate(-0.18, 0);
        } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          stepRotate(0, 0.14);
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          e.preventDefault();
          stepRotate(0, -0.14);
        } else if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          stepZoom(-0.55);
        } else if (e.key === '-') {
          e.preventDefault();
          stepZoom(0.55);
        }
      }}
      onWheel={(e) => {
        if (!enableWheelZoom) return;
        e.preventDefault();
        stepZoom(e.deltaY > 0 ? 0.45 : -0.45);
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        e.stopPropagation();
        setAutoRotate(false);
        dragRef.current = {
          active: true,
          x: e.clientX,
          y: e.clientY,
          pointerId: e.pointerId,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        e.stopPropagation();
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current.x = e.clientX;
        dragRef.current.y = e.clientY;
        applyDelta(dx, dy);
      }}
      onPointerUp={(e) => {
        if (!dragRef.current.active) return;
        e.stopPropagation();
        dragRef.current.active = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
    >
      {webglError ? (
        <div className="room-3d-unavailable">
          360° 3D view requires WebGL support in your browser.
        </div>
      ) : (
        <canvas ref={canvasRef} className="room-3d-canvas" />
      )}

      <div
        className="room-3d-hud"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!compact ? (
          <div className="room-3d-dpad" aria-label="Rotate room direction">
            <span />
            <button
              type="button"
              className="dpad-btn"
              title="Look / Rotate Up"
              onPointerDown={() => {
                setAutoRotate(false);
                holdRef.current = { yaw: 0, pitch: 1 };
              }}
              onPointerUp={() => (holdRef.current = { yaw: 0, pitch: 0 })}
              onPointerLeave={() => (holdRef.current = { yaw: 0, pitch: 0 })}
              onClick={() => stepRotate(0, 0.16)}
            >
              ↑
            </button>
            <span />
            <button
              type="button"
              className="dpad-btn"
              title="Rotate Left"
              onPointerDown={() => {
                setAutoRotate(false);
                holdRef.current = { yaw: 1, pitch: 0 };
              }}
              onPointerUp={() => (holdRef.current = { yaw: 0, pitch: 0 })}
              onPointerLeave={() => (holdRef.current = { yaw: 0, pitch: 0 })}
              onClick={() => stepRotate(0.24, 0)}
            >
              ←
            </button>
            <button
              type="button"
              className="dpad-btn center"
              title="Reset 360° Angle"
              onClick={resetView}
            >
              ⟲
            </button>
            <button
              type="button"
              className="dpad-btn"
              title="Rotate Right"
              onPointerDown={() => {
                setAutoRotate(false);
                holdRef.current = { yaw: -1, pitch: 0 };
              }}
              onPointerUp={() => (holdRef.current = { yaw: 0, pitch: 0 })}
              onPointerLeave={() => (holdRef.current = { yaw: 0, pitch: 0 })}
              onClick={() => stepRotate(-0.24, 0)}
            >
              →
            </button>
            <span />
            <button
              type="button"
              className="dpad-btn"
              title="Look / Rotate Down"
              onPointerDown={() => {
                setAutoRotate(false);
                holdRef.current = { yaw: 0, pitch: -1 };
              }}
              onPointerUp={() => (holdRef.current = { yaw: 0, pitch: 0 })}
              onPointerLeave={() => (holdRef.current = { yaw: 0, pitch: 0 })}
              onClick={() => stepRotate(0, -0.16)}
            >
              ↓
            </button>
            <span />
          </div>
        ) : null}

        <div className="room-3d-actions">
          <button
            type="button"
            className="room-3d-pill"
            onClick={() => stepZoom(-0.7)}
            title="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            className="room-3d-pill"
            onClick={() => stepZoom(0.7)}
            title="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className={`room-3d-pill ${autoRotate ? 'active' : ''}`}
            onClick={() => setAutoRotate((v) => !v)}
            title="Toggle auto rotation"
          >
            {autoRotate ? 'Auto: On' : 'Auto: Off'}
          </button>
          {compact ? (
            <button
              type="button"
              className="room-3d-pill"
              onClick={resetView}
              title="Reset angle"
            >
              Reset
            </button>
          ) : null}
        </div>
      </div>

      {!compact ? (
        <div className="room-3d-hint">
          Drag anywhere to rotate 360° (Up · Down · Left · Right)
        </div>
      ) : null}
    </div>
  );
}
