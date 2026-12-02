// Cliente de la API de películas: login JWT + CRUD sobre /movies usando fetch.
(() => {
  const $ = (id) => document.getElementById(id);
  const LS_URL = "cineapi.apiUrl";
  const LS_TOKEN = "cineapi.token";
  const LS_EMAIL = "cineapi.email";

  // ---------- Almacenamiento seguro (localStorage puede no estar disponible) ----------
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } },
  };

  const state = {
    apiUrl: (store.get(LS_URL) || window.API_CONFIG.DEFAULT_API_URL).replace(/\/+$/, ""),
    token: store.get(LS_TOKEN),
    email: store.get(LS_EMAIL),
  };

  // ---------- Utilidades de interfaz ----------
  function toast(msg, type = "") {
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    $("toasts").appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function showLast(method, url, status, body, headers) {
    const pill = $("lastStatus");
    pill.textContent = status === 0 ? "ERROR" : status;
    pill.className = "pill " + (status >= 200 && status < 300 ? "pill-ok" : "pill-err");
    const auth = headers && headers.Authorization ? "<br>Authorization: Bearer " + esc(headers.Authorization.slice(7, 27)) + "…" : "";
    $("lastReq").innerHTML = `<b>${method}</b> ${esc(url)}${auth}`;
    $("lastBody").textContent = typeof body === "string" ? body : JSON.stringify(body, null, 2);
  }

  function errorMessage(data, status) {
    if (!data) return `Error ${status}`;
    if (typeof data === "string") return data;
    if (Array.isArray(data.detail)) return data.detail.map((d) => `${d.loc?.slice(-1)[0]}: ${d.msg}`).join(" · ");
    return data.detail || data.message || `Error ${status}`;
  }

  // ---------- Cliente HTTP ----------
  async function api(path, { method = "GET", body, auth = true } = {}) {
    const url = state.apiUrl + path;
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth && state.token) headers.Authorization = `Bearer ${state.token}`;

    let res;
    try {
      res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch (e) {
      showLast(method, url, 0, `No se pudo conectar con la API.\n${e.message}\n\n¿La URL es correcta? En Render (plan gratuito) el primer acceso puede tardar ~50 s mientras el servicio despierta.`);
      throw new Error("No se pudo conectar con la API");
    }
    const text = await res.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    showLast(method, url, res.status, data, headers);

    if (res.status === 401 && auth && state.token) {
      setSession(null);
      toast("La sesión expiró o el token no es válido. Inicia sesión de nuevo.", "err");
    }
    if (!res.ok) throw Object.assign(new Error(errorMessage(data, res.status)), { status: res.status });
    return data;
  }

  // ---------- Configuración de URL ----------
  function renderApiUrl() {
    $("apiUrl").value = state.apiUrl;
    $("docsLink").href = state.apiUrl + "/docs";
  }

  $("apiForm").addEventListener("submit", (e) => {
    e.preventDefault();
    state.apiUrl = $("apiUrl").value.trim().replace(/\/+$/, "");
    store.set(LS_URL, state.apiUrl);
    renderApiUrl();
    toast("URL de la API guardada", "ok");
    ping();
  });

  async function ping() {
    const s = $("apiStatus");
    s.className = "dot dot-idle"; s.textContent = "Comprobando…";
    try {
      const r = await fetch(state.apiUrl + "/health");
      if (!r.ok) throw new Error();
      s.className = "dot dot-ok"; s.textContent = "API en línea";
    } catch {
      s.className = "dot dot-err"; s.textContent = "Sin conexión";
    }
  }
  $("pingBtn").addEventListener("click", ping);

  // ---------- Sesión ----------
  function decodeJwt(token) {
    try {
      const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(p.padEnd(p.length + ((4 - (p.length % 4)) % 4), "=")));
    } catch { return {}; }
  }

  function setSession(token, email) {
    state.token = token;
    state.email = email || null;
    if (token) { store.set(LS_TOKEN, token); store.set(LS_EMAIL, email); }
    else { store.del(LS_TOKEN); store.del(LS_EMAIL); }
    renderSession();
  }

  function renderSession() {
    const logged = Boolean(state.token);
    $("loginCard").classList.toggle("hidden", logged);
    $("sessionCard").classList.toggle("hidden", !logged);
    if (logged) {
      $("sessionUser").textContent = state.email;
      $("tokenPreview").textContent = state.token;
      const { exp } = decodeJwt(state.token);
      $("tokenExp").textContent = exp ? `Expira: ${new Date(exp * 1000).toLocaleString()}` : "";
    }
  }

  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true;
    const email = $("email").value.trim();
    try {
      const token = await api("/login", { method: "POST", body: { email, password: $("password").value }, auth: false });
      setSession(token, email);
      toast("Sesión iniciada. Token JWT guardado.", "ok");
      listAll();
    } catch (err) {
      toast(err.message, "err");
    } finally { btn.disabled = false; }
  });

  $("logoutBtn").addEventListener("click", () => {
    setSession(null);
    $("moviesBody").innerHTML = '<tr><td colspan="7" class="empty">Sesión cerrada.</td></tr>';
    $("resultsCount").textContent = "";
    toast("Sesión cerrada");
  });

  // ---------- Tabla de películas ----------
  let current = [];
  function renderMovies(list, title, flashId) {
    current = list;
    $("resultsTitle").textContent = title;
    $("resultsCount").textContent = `${list.length} resultado${list.length === 1 ? "" : "s"}`;
    if (!list.length) {
      $("moviesBody").innerHTML = '<tr><td colspan="7" class="empty">Sin resultados.</td></tr>';
      return;
    }
    $("moviesBody").innerHTML = list.map((m) => `
      <tr data-id="${m.id}" class="${m.id === flashId ? "flash" : ""}">
        <td class="num">${m.id}</td>
        <td><strong>${esc(m.title)}</strong></td>
        <td>${esc(m.overview)}</td>
        <td class="num">${esc(m.year)}</td>
        <td class="num">${Number(m.rating).toFixed(1)}</td>
        <td><span class="tag">${esc(m.category)}</span></td>
        <td><div class="actions">
          <button class="btn btn-ghost btn-sm" data-act="edit" data-id="${m.id}">Editar</button>
          <button class="btn btn-ghost btn-sm btn-danger" data-act="delete" data-id="${m.id}">Eliminar</button>
        </div></td>
      </tr>`).join("");
  }

  async function listAll(flashId) {
    if (!state.token) { toast("Primero inicia sesión para obtener el token.", "err"); return; }
    try {
      const data = await api("/movies");
      renderMovies(data, "Todas las películas", flashId);
    } catch (err) { toast(err.message, "err"); }
  }
  $("listBtn").addEventListener("click", () => listAll());

  $("idForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("searchId").value;
    try {
      const m = await api(`/movies/${encodeURIComponent(id)}`);
      renderMovies([m], `Película con ID ${id}`, m.id);
    } catch (err) {
      renderMovies([], `Película con ID ${id}`);
      toast(err.status === 404 ? `No existe una película con ID ${id}` : err.message, "err");
    }
  });

  $("catForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const cat = $("searchCat").value.trim();
    try {
      const data = await api(`/movies/?category=${encodeURIComponent(cat)}`);
      renderMovies(data, `Categoría: ${cat}`);
    } catch (err) { toast(err.message, "err"); }
  });

  $("moviesBody").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const movie = current.find((m) => m.id === id);
    if (btn.dataset.act === "edit") return startEdit(movie);
    if (!confirmDelete(movie)) return;
    btn.disabled = true;
    try {
      await api(`/movies/${id}`, { method: "DELETE" });
      toast(`Película ${id} eliminada`, "ok");
      if (Number($("movieId").value) === id) resetForm();
      listAll();
    } catch (err) { toast(err.message, "err"); btn.disabled = false; }
  });

  // Confirmación en dos clics (sin diálogos bloqueantes del navegador).
  let pendingDelete = null;
  function confirmDelete(movie) {
    if (pendingDelete === movie.id) { pendingDelete = null; return true; }
    pendingDelete = movie.id;
    toast(`Pulsa «Eliminar» otra vez para borrar «${movie.title}»`);
    setTimeout(() => { if (pendingDelete === movie.id) pendingDelete = null; }, 4000);
    return false;
  }

  // ---------- Crear / editar ----------
  function startEdit(m) {
    $("movieId").value = m.id;
    $("title").value = m.title;
    $("overview").value = m.overview;
    $("year").value = m.year;
    $("rating").value = m.rating;
    $("category").value = m.category;
    $("formTitle").textContent = `Editar película #${m.id}`;
    $("formMode").textContent = "PUT";
    $("saveBtn").textContent = "Guardar cambios";
    $("cancelEdit").classList.remove("hidden");
    $("title").focus();
  }

  function resetForm() {
    $("movieForm").reset();
    $("movieId").value = "";
    $("formTitle").textContent = "Nueva película";
    $("formMode").textContent = "POST";
    $("saveBtn").textContent = "Crear película";
    $("cancelEdit").classList.add("hidden");
  }
  $("cancelEdit").addEventListener("click", resetForm);

  $("movieForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    if (!form.checkValidity()) { form.reportValidity(); return; }
    if (!state.token) { toast("Primero inicia sesión para obtener el token.", "err"); return; }
    const id = $("movieId").value;
    const body = {
      title: $("title").value.trim(),
      overview: $("overview").value.trim(),
      year: Number($("year").value),
      rating: Number($("rating").value),
      category: $("category").value.trim(),
    };
    const btn = $("saveBtn"); btn.disabled = true;
    try {
      if (id) {
        await api(`/movies/${id}`, { method: "PUT", body });
        toast(`Película ${id} actualizada`, "ok");
        resetForm();
        listAll(Number(id));
      } else {
        const res = await api("/movies", { method: "POST", body });
        toast("Película creada", "ok");
        resetForm();
        listAll(res?.movie?.id);
      }
    } catch (err) { toast(err.message, "err"); }
    finally { btn.disabled = false; }
  });

  // ---------- Inicio ----------
  renderApiUrl();
  renderSession();
  ping();
  if (state.token) listAll();
})();
