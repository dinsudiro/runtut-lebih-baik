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
  main.innerHTML = `
    <section class="card login-card">
      <h1>Masuk ke Runtut</h1>
      <p>Kode masuk dikirim ke email yang terdaftar.</p>
      <form id="workspace-login">
        <label>Email <input type="email" name="email" autocomplete="email" maxlength="254" required></label>
        <label id="workspace-code-field" hidden>Kode dari email
          <input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" disabled>
        </label>
        <button type="submit" class="btn">Kirim kode</button>
        <button type="button" class="btn secondary" id="workspace-resend" hidden>Kirim ulang kode</button>
        <p id="workspace-login-status" role="status"></p>
      </form>
    </section>`;
  const form = document.getElementById("workspace-login");
  const info = document.getElementById("workspace-login-status");
  const button = form.querySelector('[type="submit"]');
  const resend = document.getElementById("workspace-resend");
  const code = form.elements.code;
  info.textContent = message;

  async function submit(sendCode) {
    if (!sendCode && !form.reportValidity()) return;
    if (!form.elements.email.checkValidity()) {
      form.elements.email.reportValidity();
      return;
    }
    const email = form.elements.email.value;
    const login = sendCode || code.disabled;
    button.disabled = resend.disabled = true;
    try {
      await requestWorkspace("POST", { action: login ? "send-code" : "verify-code", email, code: code.value });
      if (!login) {
        await openWorkspace();
        return;
      }
      document.getElementById("workspace-code-field").hidden = false;
      resend.hidden = false;
      code.disabled = false;
      code.required = true;
      button.textContent = "Masuk";
      info.textContent = "Kalau email terdaftar, cek kotak masuk untuk kode.";
      code.focus();
    } catch (error) {
      info.textContent = error.status ? error.message : "Koneksi terputus. Coba lagi.";
    } finally {
      button.disabled = resend.disabled = false;
    }
  }
  form.onsubmit = event => { event.preventDefault(); void submit(false); };
  resend.onclick = () => { void submit(true); };
}

async function openWorkspace() {
  try {
    const payload = await requestWorkspace();
    applyWorkspace(payload);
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
