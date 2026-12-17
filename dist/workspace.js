const apiPath = "/api/runtut";
const sessionBar = document.getElementById("workspace-session");

async function requestWorkspace(method = "GET", body) {
  const response = await fetch(apiPath, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(payload.error || "Ruang kerja tidak dapat dibuka."), { status: response.status });
  }
  return payload;
}

function resetWorkspace() {
  if (dialog.open) dialog.close();
  access = null;
  revision = 0;
  state = emptyWorkspace();
  sessionBar.hidden = true;
  document.getElementById("nav").replaceChildren();
  document.getElementById("crumbs").replaceChildren();
  document.title = "Runtut Lebih Baik";
}

function showLogin(message = "") {
  resetWorkspace();
  main.dataset.login = "";
  main.innerHTML = `
    <section class="login-layout" aria-labelledby="login-title">
      <div class="login-cover">
        <div class="login-brand"><span class="brandmark" aria-hidden="true">◫</span>Runtut Lebih Baik</div>
        <div class="login-art" aria-hidden="true">
          <div class="login-art-grid">
            <span></span><span></span><span></span>
          </div>
          <div class="login-art-orbit"></div>
          <div class="login-art-tile"></div>
        </div>
        <p class="login-cover-caption">Ruang kerja PDSA</p>
      </div>
      <div class="login-panel">
        <h1 id="login-title">Masuk ke Runtut</h1>
        <p id="login-description">Masukkan email yang terdaftar untuk menerima kode masuk.</p>
        <form id="workspace-login">
          <label id="workspace-email-field">Email
            <input type="email" name="email" autocomplete="email" placeholder="nama@domain.com" maxlength="254" required>
          </label>
          <div id="workspace-code-field" hidden>
            <div class="login-recipient"><span></span><button type="button" class="login-text-button" id="workspace-edit-email">Ubah email</button></div>
            <label>Kode dari email
              <input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" placeholder="6 angka" maxlength="6" disabled>
            </label>
          </div>
          <button type="submit" class="btn login-submit">Kirim kode</button>
          <button type="button" class="login-text-button" id="workspace-resend" hidden>Kirim ulang kode</button>
          <p id="workspace-login-status" role="status" aria-atomic="true"></p>
        </form>
      </div>
    </section>`;
  const form = document.getElementById("workspace-login");
  const info = document.getElementById("workspace-login-status");
  const button = form.querySelector('[type="submit"]');
  const resend = document.getElementById("workspace-resend");
  const editEmail = document.getElementById("workspace-edit-email");
  const emailField = document.getElementById("workspace-email-field");
  const codeField = document.getElementById("workspace-code-field");
  const recipient = codeField.querySelector("span");
  const title = document.getElementById("login-title");
  const description = document.getElementById("login-description");
  const emailInput = form.elements.email;
  const code = form.elements.code;
  info.textContent = message;
  info.dataset.tone = message ? "error" : "";

  function setCodeStep(active) {
    emailInput.readOnly = active;
    emailField.hidden = active;
    codeField.hidden = resend.hidden = !active;
    code.disabled = !active;
    code.required = active;
    code.value = "";
    recipient.textContent = active ? emailInput.value : "";
    title.textContent = active ? "Cek email lo" : "Masuk ke Runtut";
    description.textContent = active
      ? "Masukkan kode enam angka dari kotak masuk. Cek folder spam bila perlu."
      : "Masukkan email yang terdaftar untuk menerima kode masuk.";
    button.textContent = active ? "Masuk" : "Kirim kode";
  }

  async function submit(sendCode) {
    if (button.disabled || (!sendCode && !form.reportValidity())) return;
    const isFirstStep = code.disabled;
    const sending = sendCode || isFirstStep;
    const email = emailInput.value.trim();
    info.dataset.tone = "";
    info.textContent = "";
    button.disabled = resend.disabled = editEmail.disabled = true;
    button.textContent = sending ? "Mengirim kode…" : "Memeriksa kode…";
    try {
      await requestWorkspace("POST", { action: sending ? "send-code" : "verify-code", email, code: code.value });
      if (!sending) {
        await openWorkspace();
        return;
      }
      setCodeStep(true);
      if (sendCode) info.textContent = "Permintaan kode baru dikirim.";
      code.focus();
    } catch (error) {
      info.dataset.tone = "error";
      info.textContent = error.status ? error.message : "Koneksi terputus. Coba lagi.";
    } finally {
      button.disabled = resend.disabled = editEmail.disabled = false;
      button.textContent = code.disabled ? "Kirim kode" : "Masuk";
    }
  }
  form.onsubmit = event => { event.preventDefault(); void submit(false); };
  resend.onclick = () => { void submit(true); };
  editEmail.onclick = () => {
    setCodeStep(false);
    info.textContent = "";
    emailInput.focus();
    emailInput.select();
  };
}

async function openWorkspace() {
  try {
    const payload = await requestWorkspace();
    applyWorkspace(payload);
    delete main.dataset.login;
    document.getElementById("access-label").textContent = canEdit() ? "Editor" : "Hanya lihat";
    sessionBar.hidden = false;
    render();
  } catch (error) {
    showLogin(error.status === 401 ? "" : (error.status ? error.message : "Koneksi terputus. Coba lagi."));
  }
}

async function runChange(change, { form = false } = {}) {
  if (working || !access) return;
  const before = clone(state);
  const beforeHash = location.hash;
  working = true;
  pendingNotice = "";
  main.inert = true;
  sessionBar.inert = true;
  const submit = dialog.querySelector('[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    const result = change();
    if (typeof result === "string" && form) {
      dialog.querySelector(".form-error").textContent = result;
      return;
    }
    const changed = JSON.stringify(before) !== JSON.stringify(state);
    if (changed) {
      if (!canEdit()) throw Object.assign(new Error("Akun ini hanya bisa melihat data."), { status: 403 });
      const payload = await requestWorkspace("PUT", { data: state, revision });
      revision = payload.revision;
      access = payload.role;
    }
    const notice = pendingNotice;
    pendingNotice = null;
    if (form && typeof result !== "function" && dialog.open) dialog.close();
    if (form || changed) render();
    if (form && typeof result === "function") result();
    if (notice) flash(notice);
  } catch (error) {
    state = before;
    location.hash = beforeHash;
    pendingNotice = null;
    if (dialog.open) dialog.close();
    if ([401, 403, 409].includes(error.status)) await openWorkspace();
    render();
    flash(error.status === 409
      ? "Data terbaru dimuat. Perubahan lo belum disimpan. Buka ulang formulir untuk coba lagi."
      : "Perubahan belum terkonfirmasi. Muat ulang data sebelum mencoba lagi.");
  } finally {
    working = false;
    pendingNotice = null;
    main.inert = false;
    sessionBar.inert = false;
    if (submit) submit.disabled = false;
  }
}

document.getElementById("workspace-refresh").onclick = () => { if (!working) void openWorkspace(); };
document.getElementById("workspace-logout").onclick = async () => {
  if (working) return;
  try {
    await requestWorkspace("DELETE");
    showLogin("Lo sudah keluar.");
  } catch {
    flash("Koneksi terputus. Coba keluar lagi.");
  }
};
