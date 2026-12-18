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

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const params = new URLSearchParams(window.location.search);
  const id = params.get('id') || '';
  const token = params.get('token') || '';
  const intendedAction = params.get('action') === 'reject' ? 'reject' : 'approve';
  const card = document.getElementById('approvalCard');

  function renderDetails(b) {
    return `
      <div class="detail-list">
        <div class="detail-item"><span class="detail-key">Room</span><span class="detail-val">${esc(b.room_name)}</span></div>
        <div class="detail-item"><span class="detail-key">Meeting Title</span><span class="detail-val">${esc(b.title)}</span></div>
        <div class="detail-item"><span class="detail-key">Requested By</span><span class="detail-val">${esc(b.booked_by)}</span></div>
        <div class="detail-item"><span class="detail-key">Requester Email</span><span class="detail-val">${esc(b.requester_email)}</span></div>
        <div class="detail-item"><span class="detail-key">Date</span><span class="detail-val tnum">${esc(b.booking_date)}</span></div>
        <div class="detail-item"><span class="detail-key">Time</span><span class="detail-val tnum">${esc(b.start_time)} – ${esc(b.end_time)} IST</span></div>
        <div class="detail-item"><span class="detail-key">Status</span><span class="detail-val">${esc(b.status)}</span></div>
      </div>`;
  }

  async function init() {
    try {
      const resp = await fetch(`/api/approval?id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`);
      const data = await resp.json();

      if (data.appName) {
        document.getElementById('approveBrand').textContent = `${data.appName} · Nebula Approval`;
      }

      if (data.error) {
        card.innerHTML = `
          <div class="alert alert-error"><span>${esc(data.error)}</span></div>
          ${data.booking ? renderDetails(data.booking) : ''}
          <a href="/" class="btn btn-primary">Open Room Dashboard</a>`;
        return;
      }

      const b = data.booking;
      const conflictBanner = data.conflict
        ? `<div class="alert alert-error"><span>${esc(data.conflict)}</span></div>`
        : '';

      const pinField = data.requiresPin
        ? `<div class="field"><label for="approverPin">Approver PIN</label><input id="approverPin" type="password" required placeholder="Enter Approver PIN"></div>`
        : '';

      const buttonsHtml = intendedAction === 'approve'
        ? `<button type="button" data-decide="approve" class="btn btn-success" ${data.conflict ? 'disabled' : ''}>Confirm Approval</button>
           <button type="button" data-decide="reject" class="btn btn-ghost">Reject Instead</button>`
        : `<button type="button" data-decide="reject" class="btn btn-danger">Confirm Rejection</button>
           <button type="button" data-decide="approve" class="btn btn-ghost" ${data.conflict ? 'disabled' : ''}>Approve Instead</button>`;

      card.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <h2 class="panel-title" style="font-size:20px;">Nebula Booking Request</h2>
          <span class="approval-badge">Approver: ${esc(data.approverEmail)}</span>
        </div>
        ${renderDetails(b)}
        ${conflictBanner}
        <div id="decisionAlert" style="display:none;"></div>
        <form id="approvalForm" style="display:grid;gap:14px;">
          ${pinField}
          <div class="field">
            <label for="decisionNote">Note for Requester (optional)</label>
            <input id="decisionNote" type="text" maxlength="255" placeholder="e.g., Approved — please wrap up by 16:00">
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">${buttonsHtml}</div>
        </form>`;

      card.querySelectorAll('[data-decide]').forEach((btn) => {
        btn.addEventListener('click', async function () {
          const decision = btn.getAttribute('data-decide');
          const note = document.getElementById('decisionNote')?.value || '';
          const pin = document.getElementById('approverPin')?.value || '';
          const alertBox = document.getElementById('decisionAlert');

          card.querySelectorAll('[data-decide]').forEach((bEl) => (bEl.disabled = true));

          try {
            const postResp = await fetch('/api/approval', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: Number(id), token, decision, note, pin }),
            });
            const res = await postResp.json();
            if (res.ok) {
              card.innerHTML = `
                <div class="alert alert-success"><span>${esc(res.message)}</span></div>
                ${res.booking ? renderDetails(res.booking) : ''}
                <a href="/" class="btn btn-primary">View Updated Dashboard</a>`;
            } else {
              alertBox.className = 'alert alert-error';
              alertBox.innerHTML = `<span>${esc(res.message || 'Could not process decision.')}</span>`;
              alertBox.style.display = 'flex';
              card.querySelectorAll('[data-decide]').forEach((bEl) => (bEl.disabled = false));
            }
          } catch (err) {
            alertBox.className = 'alert alert-error';
            alertBox.innerHTML = '<span>Network error while saving decision.</span>';
            alertBox.style.display = 'flex';
            card.querySelectorAll('[data-decide]').forEach((bEl) => (bEl.disabled = false));
          }
        });
      });
    } catch (err) {
      card.innerHTML = '<div class="alert alert-error"><span>Failed to load approval details from server.</span></div>';
    }
  }

  init();
})();
