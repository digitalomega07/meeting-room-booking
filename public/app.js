(function () {
  const root = document.documentElement;
  const toggleBtn = document.getElementById('themeToggle');
  const labelEl = document.getElementById('themeLabel');

  function syncThemeLabel() {
    const isDark = root.getAttribute('data-theme') === 'dark';
    if (labelEl) labelEl.textContent = isDark ? 'Light' : 'Dark';
    if (toggleBtn) toggleBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
  }
  syncThemeLabel();

  if (toggleBtn) {
    toggleBtn.addEventListener('click', function () {
      const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('room_theme', next);
      } catch (_) {}
      syncThemeLabel();
    });
  }

  // Dashboard state
  let currentView = 'today';
  let latestData = null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showFlash(type, message) {
    const el = document.getElementById('flashBanner');
    if (!el) return;
    el.className = `alert ${type === 'success' ? 'alert-success' : 'alert-error'}`;
    el.innerHTML = `<span>${esc(message)}</span>`;
    el.style.display = 'flex';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function hideFlash() {
    const el = document.getElementById('flashBanner');
    if (el) el.style.display = 'none';
  }

  function statusPill(state) {
    if (state === 'occupied') {
      return '<span class="pill pill-red"><span class="pill-dot"></span>Occupied</span>';
    }
    if (state === 'starting_soon') {
      return '<span class="pill pill-amber"><span class="pill-dot"></span>Starting Soon</span>';
    }
    return '<span class="pill pill-green"><span class="pill-dot"></span>Available</span>';
  }

  function requestStatusPill(status) {
    if (status === 'approved') return '<span class="pill pill-green"><span class="pill-dot"></span>Approved</span>';
    if (status === 'pending') return '<span class="pill pill-amber"><span class="pill-dot"></span>Pending</span>';
    if (status === 'rejected') return '<span class="pill pill-red"><span class="pill-dot"></span>Rejected</span>';
    return `<span class="pill pill-slate"><span class="pill-dot"></span>${esc(status)}</span>`;
  }

  function generateStartSlots() {
    const out = [];
    for (let h = 9; h < 19; h++) {
      out.push(`${String(h).padStart(2, '0')}:00`);
      out.push(`${String(h).padStart(2, '0')}:30`);
    }
    return out;
  }

  function generateEndSlots() {
    const out = [];
    for (let h = 9; h < 19; h++) {
      if (h !== 9) out.push(`${String(h).padStart(2, '0')}:00`);
      out.push(`${String(h).padStart(2, '0')}:30`);
    }
    out.push('19:00');
    return out;
  }

  function defaultSlotPair(targetDate, istNow) {
    if (targetDate !== istNow.isoDate) {
      return ['09:00', '09:30'];
    }
    let nextSlot = Math.ceil((istNow.minuteOfDay + 1) / 30) * 30;
    const minStart = 9 * 60;
    const maxStart = 19 * 60 - 30;
    if (nextSlot < minStart) nextSlot = minStart;
    if (nextSlot > maxStart) nextSlot = maxStart;
    const endSlot = Math.min(19 * 60, nextSlot + 30);
    return [
      `${String(Math.floor(nextSlot / 60)).padStart(2, '0')}:${String(nextSlot % 60).padStart(2, '0')}`,
      `${String(Math.floor(endSlot / 60)).padStart(2, '0')}:${String(endSlot % 60).padStart(2, '0')}`,
    ];
  }

  function addDaysIso(isoDate, days) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
  }

  function formatDayHeading(isoDate) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'long',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  }

  function toMinuteOfDay(hm) {
    const [h, m] = hm.split(':').map(Number);
    return h * 60 + m;
  }

  function renderCardsAndTimeline(data) {
    const container = document.getElementById('mainViewContainer');
    const targetDate = currentView === 'tomorrow' ? data.tomorrow : data.today;
    const [defStart, defEnd] = defaultSlotPair(targetDate, data.now);
    const startSlots = generateStartSlots();
    const endSlots = generateEndSlots();

    const cardsHtml = data.rooms.map((room) => {
      const roomRowsAll = data.bookings.filter(
        (b) => b.booking_date === targetDate && b.room_id === room.id
      );
      const approvedCount = roomRowsAll.filter((b) => b.status === 'approved').length;
      const pendingCount = roomRowsAll.filter((b) => b.status === 'pending').length;
      const st = data.targetStatuses[room.id] || { state: 'available', now: null, next: null };

      const nowBlock = st.now
        ? `<div class="slot-title" title="${esc(st.now.title)}">${esc(st.now.title)}</div>
           <div class="slot-meta tnum">${esc(st.now.start_time)}–${esc(st.now.end_time)} · ${esc(st.now.booked_by)}</div>`
        : `<div class="slot-title">Free</div>
           <div class="slot-meta tnum">${approvedCount} booked${pendingCount ? ` · ${pendingCount} pending` : ''}</div>`;

      const nextBlock = st.next
        ? `<div class="slot-title" title="${esc(st.next.title)}">${esc(st.next.title)}</div>
           <div class="slot-meta tnum">${esc(st.next.start_time)}–${esc(st.next.end_time)} · ${esc(st.next.booked_by)}</div>`
        : `<div class="slot-title">No upcoming meetings</div>
           <div class="slot-meta">Open for remaining slots</div>`;

      const startOptions = startSlots
        .map((s) => `<option value="${s}" ${s === defStart ? 'selected' : ''}>${s}</option>`)
        .join('');
      const endOptions = endSlots
        .map((s) => `<option value="${s}" ${s === defEnd ? 'selected' : ''}>${s}</option>`)
        .join('');

      return `
        <article class="room-card accent-${esc(room.accent)}">
          <div class="room-header">
            <div>
              <h2 class="room-name">
                ${esc(room.name)}
                ${room.requiresApproval ? '<span class="approval-badge">Approval: Sameer Sheikh</span>' : ''}
              </h2>
              <div class="room-tagline">${esc(room.tagline)}</div>
            </div>
            ${statusPill(st.state)}
          </div>

          <div class="status-split">
            <div class="slot-box">
              <div class="slot-kicker">${currentView === 'today' ? 'Now' : 'Day Status'}</div>
              ${nowBlock}
            </div>
            <div class="slot-box">
              <div class="slot-kicker">Next</div>
              ${nextBlock}
            </div>
          </div>

          <form class="book-form" data-room-id="${esc(room.id)}">
            <div class="field">
              <label>Meeting Title / Purpose</label>
              <input name="title" type="text" maxlength="200" required placeholder="e.g., Q4 Portfolio Review">
            </div>
            <div class="form-row-2">
              <div class="field">
                <label>Your Name</label>
                <input name="bookedBy" type="text" maxlength="120" required placeholder="Full name">
              </div>
              <div class="field">
                <label>Work Email</label>
                <input name="requesterEmail" type="email" maxlength="190" required placeholder="name@omegafinancial.co.in">
              </div>
            </div>
            <div class="form-row-3">
              <div class="field">
                <label>Date</label>
                <input name="bookingDate" type="date" min="${esc(data.today)}" value="${esc(targetDate)}" required>
              </div>
              <div class="field">
                <label>Start (IST)</label>
                <select name="startTime" required>${startOptions}</select>
              </div>
              <div class="field">
                <label>End (IST)</label>
                <select name="endTime" required>${endOptions}</select>
              </div>
            </div>
            <button type="submit" class="btn ${room.requiresApproval ? 'btn-amber' : 'btn-primary'}">
              ${room.requiresApproval ? 'Request Nebula (Send for Approval)' : `Book ${esc(room.name)}`}
            </button>
          </form>
        </article>`;
    }).join('');

    let timelineHtml = '';
    if (currentView === 'today') {
      const startMin = 9 * 60;
      const totalSpan = 10 * 60; // 09:00 to 19:00
      const nowMin = data.now.minuteOfDay;
      const showNow = nowMin >= startMin && nowMin <= 19 * 60;
      const nowPct = showNow ? ((nowMin - startMin) / totalSpan) * 100 : 0;

      const rowsHtml = data.rooms.map((room) => {
        const rows = data.bookings.filter(
          (b) => b.booking_date === data.today && b.room_id === room.id
        );
        const blocks = rows.map((b) => {
          const s = toMinuteOfDay(b.start_time);
          const e = toMinuteOfDay(b.end_time);
          const left = Math.max(0, ((s - startMin) / totalSpan) * 100);
          const width = Math.max(1.5, ((e - s) / totalSpan) * 100);
          const cls = b.status === 'pending' ? 'blk-pending' : 'blk-approved';
          const tip = `${b.title} (${b.start_time}–${b.end_time} · ${b.booked_by})`;
          return `<div class="timeline-block ${cls}" style="left:${left.toFixed(3)}%;width:${width.toFixed(3)}%;" title="${esc(tip)}">${esc(b.title)}</div>`;
        }).join('');

        return `
          <div class="timeline-row">
            <div class="timeline-room-label">${esc(room.name)}</div>
            <div class="timeline-track">
              <div class="timeline-gridline" style="left:20%;"></div>
              <div class="timeline-gridline" style="left:40%;"></div>
              <div class="timeline-gridline" style="left:60%;"></div>
              <div class="timeline-gridline" style="left:80%;"></div>
              ${showNow ? `<div class="timeline-now-line" style="left:${nowPct.toFixed(3)}%;" title="Current time (IST)"></div>` : ''}
              ${blocks}
            </div>
          </div>`;
      }).join('');

      timelineHtml = `
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Today's Timeline</h2>
              <div class="panel-sub tnum">09:00 – 19:00 IST · Solid = Confirmed · Dashed Amber = Pending Nebula Approval</div>
            </div>
          </div>
          <div class="timeline-axis tnum">
            <span>09:00</span><span>11:00</span><span>13:00</span><span>15:00</span><span>17:00</span><span>19:00</span>
          </div>
          ${rowsHtml}
        </section>`;
    }

    container.innerHTML = `<section class="rooms-grid">${cardsHtml}</section>${timelineHtml}`;
    bindBookingForms();
  }

  function renderWeekView(data) {
    const container = document.getElementById('mainViewContainer');
    let html = `
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">7-Day Room Schedule</h2>
            <div class="panel-sub">Switch to Today or Tomorrow to quick-book, or view all confirmed & pending slots for the week below.</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="jumpTodayBtn">+ New Booking</button>
        </div>`;

    for (let offset = 0; offset < 7; offset++) {
      const iso = addDaysIso(data.today, offset);
      html += `<div class="day-section-title"><span>${esc(formatDayHeading(iso))}</span>${offset === 0 ? '<span class="pill pill-green">Today</span>' : ''}</div>`;
      html += '<div class="rooms-grid" style="margin-bottom:14px;">';
      for (const room of data.rooms) {
        const items = data.bookings.filter((b) => b.booking_date === iso && b.room_id === room.id);
        const body = items.length === 0
          ? '<div class="slot-meta">Available all day (09:00–19:00)</div>'
          : `<div style="display:grid;gap:6px;">${items.map((b) => `
              <div class="slot-box" style="min-height:auto;padding:8px 11px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div>
                  <div class="slot-title">${esc(b.title)}</div>
                  <div class="slot-meta tnum">${esc(b.start_time)}–${esc(b.end_time)} · ${esc(b.booked_by)}</div>
                </div>
                ${requestStatusPill(b.status)}
              </div>`).join('')}</div>`;

        html += `
          <div class="room-card accent-${esc(room.accent)}" style="padding:15px 18px;gap:10px;">
            <div class="room-header">
              <strong style="font-size:16px;">${esc(room.name)}</strong>
              <span class="pill ${items.length > 0 ? 'pill-amber' : 'pill-green'}">${items.length} slot${items.length === 1 ? '' : 's'}</span>
            </div>
            ${body}
          </div>`;
      }
      html += '</div>';
    }
    html += '</section>';
    container.innerHTML = html;

    const jumpBtn = document.getElementById('jumpTodayBtn');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => switchView('today'));
    }
  }

  function renderTables(data) {
    const nebulaWrap = document.getElementById('nebulaTableWrap');
    if (nebulaWrap) {
      if (!data.nebulaRequests.length) {
        nebulaWrap.innerHTML = '<div class="panel-sub">No Nebula booking requests yet.</div>';
      } else {
        nebulaWrap.innerHTML = `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Date & Time (IST)</th><th>Meeting Title</th><th>Requested By</th><th>Status</th><th>Approver Note</th></tr>
              </thead>
              <tbody>
                ${data.nebulaRequests.map((r) => `
                  <tr>
                    <td class="tnum"><strong>${esc(r.booking_date)}</strong><br><span class="panel-sub">${esc(r.start_time)}–${esc(r.end_time)}</span></td>
                    <td>${esc(r.title)}</td>
                    <td>${esc(r.booked_by)}<br><span class="panel-sub">${esc(r.requester_email)}</span></td>
                    <td>${requestStatusPill(r.status)}</td>
                    <td class="panel-sub">${r.decision_note ? esc(r.decision_note) : '—'}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>`;
      }
    }

    const rangeStart = currentView === 'tomorrow' ? data.tomorrow : data.today;
    const rangeEnd = currentView === 'week' ? data.weekEnd : rangeStart;
    const filtered = data.bookings.filter((b) => b.booking_date >= rangeStart && b.booking_date <= rangeEnd);

    const listTitle = document.getElementById('bookingsListTitle');
    if (listTitle) {
      listTitle.textContent = `Scheduled Bookings (${currentView.charAt(0).toUpperCase() + currentView.slice(1)})`;
    }

    const bookingsWrap = document.getElementById('bookingsTableWrap');
    if (bookingsWrap) {
      if (!filtered.length) {
        bookingsWrap.innerHTML = '<div class="panel-sub">No confirmed or pending bookings in this view.</div>';
      } else {
        bookingsWrap.innerHTML = `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Room</th><th>Date & Time (IST)</th><th>Title</th><th>Host</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                ${filtered.map((b) => `
                  <tr>
                    <td><strong>${esc(b.room_name)}</strong></td>
                    <td class="tnum">${esc(b.booking_date)} · ${esc(b.start_time)}–${esc(b.end_time)}</td>
                    <td>${esc(b.title)}</td>
                    <td>${esc(b.booked_by)}</td>
                    <td>${requestStatusPill(b.status)}</td>
                    <td>
                      <button type="button" class="btn btn-ghost btn-sm"
                        data-cancel-id="${b.id}"
                        data-cancel-summary="${esc(`${b.room_name} · ${b.title} (${b.booking_date} ${b.start_time}–${b.end_time})`)}">Cancel</button>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>`;

        bookingsWrap.querySelectorAll('[data-cancel-id]').forEach((btn) => {
          btn.addEventListener('click', function () {
            openCancelModal(btn.getAttribute('data-cancel-id'), btn.getAttribute('data-cancel-summary'));
          });
        });
      }
    }
  }

  function bindBookingForms() {
    document.querySelectorAll('form.book-form').forEach((form) => {
      const startSel = form.querySelector('select[name="startTime"]');
      const endSel = form.querySelector('select[name="endTime"]');

      if (startSel && endSel) {
        startSel.addEventListener('change', function () {
          if (endSel.value <= startSel.value) {
            const [hh, mm] = startSel.value.split(':').map(Number);
            const nextMin = hh * 60 + mm + 30;
            const nextVal = `${String(Math.floor(nextMin / 60)).padStart(2, '0')}:${String(nextMin % 60).padStart(2, '0')}`;
            if ([...endSel.options].some((o) => o.value === nextVal)) {
              endSel.value = nextVal;
            }
          }
        });
      }

      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        hideFlash();
        const submitBtn = form.querySelector('button[type="submit"]');
        const originalText = submitBtn.textContent;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting…';

        const fd = new FormData(form);
        const payload = {
          roomId: form.getAttribute('data-room-id'),
          title: fd.get('title'),
          bookedBy: fd.get('bookedBy'),
          requesterEmail: fd.get('requesterEmail'),
          bookingDate: fd.get('bookingDate'),
          startTime: fd.get('startTime'),
          endTime: fd.get('endTime'),
        };

        try {
          const resp = await fetch('/api/bookings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const res = await resp.json();
          if (res.ok) {
            showFlash('success', res.message);
            form.reset();
            await loadDashboard();
          } else {
            showFlash('error', res.message || 'Booking failed.');
          }
        } catch (err) {
          showFlash('error', 'Network error while submitting booking.');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = originalText;
        }
      });
    });
  }

  // Cancel modal logic
  const modal = document.getElementById('cancelModal');
  const cancelIdInput = document.getElementById('cancelBookingId');
  const cancelSummaryEl = document.getElementById('cancelSummary');
  const cancelVerifierEl = document.getElementById('cancelVerifier');
  const closeCancelBtn = document.getElementById('closeCancelModal');
  const cancelForm = document.getElementById('cancelForm');

  function openCancelModal(id, summary) {
    if (!modal) return;
    cancelIdInput.value = id || '';
    cancelSummaryEl.textContent = summary || '';
    cancelVerifierEl.value = '';
    modal.classList.add('open');
  }

  function closeCancelModal() {
    if (modal) modal.classList.remove('open');
  }

  if (closeCancelBtn) closeCancelBtn.addEventListener('click', closeCancelModal);
  if (modal) {
    modal.addEventListener('click', function (ev) {
      if (ev.target === modal) closeCancelModal();
    });
  }

  if (cancelForm) {
    cancelForm.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      const id = cancelIdInput.value;
      const verifier = cancelVerifierEl.value;
      try {
        const resp = await fetch(`/api/bookings/${encodeURIComponent(id)}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ verifier }),
        });
        const res = await resp.json();
        closeCancelModal();
        if (res.ok) {
          showFlash('success', res.message);
          await loadDashboard();
        } else {
          showFlash('error', res.message || 'Could not cancel booking.');
        }
      } catch (err) {
        closeCancelModal();
        showFlash('error', 'Network error while cancelling booking.');
      }
    });
  }

  // View switching
  function switchView(view) {
    currentView = view;
    document.querySelectorAll('.segmented button[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });
    loadDashboard();
  }

  document.querySelectorAll('.segmented button[data-view]').forEach((btn) => {
    btn.addEventListener('click', function () {
      switchView(btn.getAttribute('data-view'));
    });
  });

  async function loadDashboard() {
    try {
      const resp = await fetch(`/api/dashboard?view=${encodeURIComponent(currentView)}`);
      const data = await resp.json();
      if (!data.ok) {
        showFlash('error', data.message || 'Failed to load dashboard.');
        return;
      }
      latestData = data;

      document.getElementById('brandTitle').textContent = `${data.appName} · Meeting Rooms`;
      document.getElementById('istClock').textContent = `${data.now.displayLabel} · ${data.now.hm} IST`;
      document.getElementById('kpiAvailable').textContent = `${data.kpis.availableNow} / ${data.kpis.totalRooms}`;
      document.getElementById('kpiOccupied').textContent = String(data.kpis.occupiedNow);
      document.getElementById('kpiPending').textContent = String(data.kpis.pendingNebula);
      document.getElementById('nebulaApproverSub').textContent = `Live tracking of Nebula requests sent to ${data.approverEmail}`;

      if (currentView === 'week') {
        renderWeekView(data);
      } else {
        renderCardsAndTimeline(data);
      }
      renderTables(data);
    } catch (err) {
      document.getElementById('mainViewContainer').innerHTML =
        '<div class="alert alert-error"><span>Could not connect to server/database. Check your Hostinger environment variables and MySQL status.</span></div>';
    }
  }

  loadDashboard();
  // Auto-refresh every 30s (skipped if user is currently typing inside a form input)
  setInterval(function () {
    const activeTag = document.activeElement ? document.activeElement.tagName : '';
    if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(activeTag) && (!modal || !modal.classList.contains('open'))) {
      loadDashboard();
    }
  }, 30000);
})();
