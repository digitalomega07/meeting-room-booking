'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { RoomConfig } from '@/lib/types';
import { Room3DViewer } from './Room3DViewer';

interface RoomPhotoBoxProps {
  room: RoomConfig;
  allRooms?: RoomConfig[];
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
}

function CubeIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
      <line x1="12" y1="22.08" x2="12" y2="12" />
    </svg>
  );
}

function ExpandIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

export function RoomPhotoBox({
  room,
  allRooms,
  imgClassName,
  loading = 'lazy',
}: RoomPhotoBoxProps) {
  const [inline3D, setInline3D] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalRoom, setModalRoom] = useState<RoomConfig>(room);

  useEffect(() => {
    setModalRoom(room);
  }, [room]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  function stop(ev: MouseEvent) {
    ev.stopPropagation();
  }

  return (
    <>
      <div
        className="room-photo-box"
        onClick={(e) => {
          if (inline3D) e.stopPropagation();
        }}
      >
        {inline3D ? (
          <>
            <Room3DViewer room={room} compact />
            <div className="room-photo-top-actions" onClick={stop}>
              <button
                type="button"
                className="photo-3d-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setModalRoom(room);
                  setModalOpen(true);
                }}
                title="Open full-screen 360° room tour"
              >
                <ExpandIcon />
                <span>Full</span>
              </button>
              <button
                type="button"
                className="photo-3d-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setInline3D(false);
                }}
                title="Back to 2D photo"
              >
                2D
              </button>
            </div>
          </>
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={imgClassName}
              src={room.imageUrl}
              alt={`${room.name} meeting room`}
              loading={loading}
            />
            <div className="room-photo-badge-group" onClick={stop}>
              <button
                type="button"
                className="photo-3d-btn primary"
                onClick={(e) => {
                  e.stopPropagation();
                  setInline3D(true);
                }}
                title={`View ${room.name} in 360° (rotate up, down, left, right)`}
              >
                <CubeIcon />
                <span>360° View</span>
              </button>
              <button
                type="button"
                className="photo-3d-btn icon-only"
                onClick={(e) => {
                  e.stopPropagation();
                  setModalRoom(room);
                  setModalOpen(true);
                }}
                title={`Open ${room.name} full-screen 360° tour`}
                aria-label={`Expand ${room.name} 360° view`}
              >
                <ExpandIcon />
              </button>
            </div>
          </>
        )}
      </div>

      {modalOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="modal-backdrop open"
              role="dialog"
              aria-modal="true"
              aria-label={`${modalRoom.name} 360 degree room view`}
              onClick={() => setModalOpen(false)}
            >
              <div
                className="modal-card modal-3d-card"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modal-3d-head">
                  <div>
                    <h3 className="panel-title">
                      {modalRoom.name} · 360° Room View
                    </h3>
                    <div className="panel-sub">{modalRoom.tagline}</div>
                  </div>
                  <div className="modal-3d-head-right">
                    {allRooms && allRooms.length > 1 ? (
                      <div className="segmented modal-3d-rooms" role="tablist" aria-label="Switch room">
                        {allRooms.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            role="tab"
                            aria-selected={r.id === modalRoom.id}
                            className={r.id === modalRoom.id ? 'active' : ''}
                            onClick={() => setModalRoom(r)}
                          >
                            {r.name}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setModalOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                </div>

                <div className="modal-3d-stage-wrap">
                  <Room3DViewer room={modalRoom} enableWheelZoom />
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
