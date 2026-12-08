(function () {
  "use strict";
  var KEY = "heater-password";
  var MIN = 10, MAX = 45, STEP = 1;
  var HM = function (ms) { var d = new Date(ms); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); };
  // Display order Monday first; values 0=Sunday..6=Saturday.
  var DAYS = [[1, "Пн"], [2, "Вт"], [3, "Ср"], [4, "Чт"], [5, "Пт"], [6, "Сб"], [0, "Вс"]];
  var $ = function (id) { return document.getElementById(id); };
  // iOS Safari: no pinch/double-tap zoom.
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });

  var state = { on: false, temp: 0, online: true };
  var entries = [];
  var scheduleLoaded = false;
  var timer = null;
  var pendingTemp = null;
  var tempTimer = null;
  var addOn = true;
  var selectedDays = {};

  function password() { return localStorage.getItem(KEY) || ""; }

  function showLogin(msg) {
    localStorage.removeItem(KEY);
    $("app").hidden = true;
    $("login").hidden = false;
    $("login-error").textContent = msg || "";
    $("password").value = "";
  }
  function showApp() { $("login").hidden = true; $("app").hidden = false; }
  function setError(msg) { $("error").textContent = msg || ""; }

  // Server errors in Russian; keeps the detail after the colon when there is one.
  function describeError(status, detail) {
    detail = typeof detail === "string" ? detail : "";
    var i = detail.indexOf(": ");
    var tail = i >= 0 ? detail.slice(i + 2) : detail;
    if (status === 502) return "Панель не ответила" + (tail ? ": " + tail : "");
    if (status === 500) return "Ошибка сервера";
    if (status === 400) return "Неверные данные" + (tail ? ": " + tail : "");
    return detail || ("Ошибка " + status);
  }

  function api(method, path, body) {
    var opts = { method: method, headers: { Authorization: "Bearer " + password() } };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(path, opts).then(function (r) {
      if (r.status === 401) { showLogin("Неверный пароль"); throw new Error("unauthorized"); }
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) throw new Error(describeError(r.status, data.error));
        return data;
      });
    });
  }

  function guard(p) {
    return p.catch(function (e) {
      if (e.message === "unauthorized") return;
      setError(e instanceof TypeError ? "Нет связи с сервером" : e.message);
    });
  }

  function fmt(n) { var r = Math.round(n * 2) / 2; return (r % 1 === 0 ? String(r) : r.toFixed(1).replace(".", ",")) + "°"; }

  function renderCronIssue() {
    var c = state.cronIssue, el = $("cron-issue");
    if (!c) { el.hidden = true; el.textContent = ""; return; }
    el.textContent = c.time + " " + (c.on ? "Включить" : "Выключить") + " не выполнено: " + c.message +
      " (последняя попытка " + HM(c.at) + ")";
    el.hidden = false;
  }

  function renderState() {
    var el = $("state");
    if (!state.online) {
      el.textContent = state.offline ? "Панель не в сети" : "Ошибка Tuya: " + (state.error || "неизвестная ошибка");
      el.className = "state";
    } else {
      el.textContent = state.on ? "Включено" : "Выключено";
      el.className = "state" + (state.on ? " on" : "");
    }
    renderCronIssue();
    $("current").textContent = typeof state.current === "number" ? fmt(state.current) : "–";
    var t = pendingTemp !== null ? pendingTemp : state.temp;
    $("target").textContent = t ? fmt(t) : "–";
    var p = $("power");
    p.textContent = state.on ? "Выключить" : "Включить";
    p.className = "big" + (state.on ? " on" : "");
  }

  function loadState() {
    return guard(api("GET", "/api/state").then(function (s) {
      state = s;
      if (typeof s.min === "number") MIN = s.min;
      if (typeof s.max === "number") MAX = s.max;
      setError("");
      renderState();
    }));
  }

  $("power").addEventListener("click", function () {
    // Optimistic: flip the button at once, roll back if the panel did not take the command.
    var prev = state.on, next = !prev;
    state.on = next;
    renderState();
    guard(api("POST", "/api/power", { on: next }).then(function () {
      setError("");
    }, function (e) { state.on = prev; renderState(); throw e; }));
  });

  function bumpTemp(d) {
    var base = pendingTemp !== null ? pendingTemp : (state.temp || 20);
    pendingTemp = Math.min(MAX, Math.max(MIN, Math.round(base + d)));
    renderState();
    clearTimeout(tempTimer);
    tempTimer = setTimeout(function () {
      var t = pendingTemp;
      guard(api("POST", "/api/temp", { temp: t }).then(function () {
        state.temp = t;
        if (pendingTemp === t) pendingTemp = null;
        setError("");
        renderState();
      }, function (e) { pendingTemp = null; renderState(); throw e; }));
    }, 250);
  }
  $("temp-down").addEventListener("click", function () { bumpTemp(-STEP); });
  $("temp-up").addEventListener("click", function () { bumpTemp(STEP); });

  // Timer
  function renderTimer() {
    var s = $("timer-status");
    if (timer && timer.at) {
      var mins = Math.max(0, Math.ceil((timer.at - Date.now()) / 60000));
      var h = Math.floor(mins / 60), m = mins % 60;
      var left = (h ? h + " ч " : "") + m + " мин";
      s.textContent = (timer.action.on ? "Включить" : "Выключить") + " через " + left;
      $("timer-cancel").hidden = false;
    } else {
      s.textContent = "Не задан";
      $("timer-cancel").hidden = true;
    }
  }
  function loadTimer() {
    return guard(api("GET", "/api/timer").then(function (t) { timer = t; setError(""); renderTimer(); }));
  }
  function setTimer(on) {
    var minutes = Number($("timer-minutes").value);
    if (!(minutes >= 1 && minutes <= 10080)) { setError("Минуты: от 1 до 10080"); return; }
    guard(api("PUT", "/api/timer", { minutes: minutes, on: on }).then(function (t) {
      timer = t; setError(""); renderTimer();
    }));
  }
  $("timer-on").addEventListener("click", function () { setTimer(true); });
  $("timer-off").addEventListener("click", function () { setTimer(false); });
  $("timer-cancel").addEventListener("click", function () {
    guard(api("DELETE", "/api/timer").then(function () { timer = null; setError(""); renderTimer(); }));
  });

  // Schedule
  function dayLabel(days) {
    return DAYS.filter(function (d) { return days.indexOf(d[0]) !== -1; })
      .map(function (d) { return d[1]; }).join(" ");
  }
  function renderSchedule() {
    var ul = $("schedule");
    ul.textContent = "";
    $("schedule-failed").hidden = scheduleLoaded;
    $("add-open").hidden = !scheduleLoaded || !$("add-form").hidden;
    if (!scheduleLoaded) { $("add-form").hidden = true; $("schedule-empty").hidden = true; return; }
    $("schedule-empty").hidden = entries.length > 0;
    entries.forEach(function (e) {
      var li = document.createElement("li");
      if (!e.enabled) li.className = "disabled";
      var what = document.createElement("div");
      what.className = "what" + (e.action.on ? " on" : "");
      what.textContent = e.time + "  " + (e.action.on ? "Включить" : "Выключить") +
        (typeof e.action.temp === "number" ? " · " + fmt(e.action.temp) : "");
      var when = document.createElement("div");
      when.className = "when";
      when.textContent = dayLabel(e.days);
      var row = document.createElement("div");
      row.className = "row";
      var tg = document.createElement("button");
      tg.type = "button";
      tg.textContent = e.enabled ? "Отключить" : "Включить";
      tg.addEventListener("click", function () {
        saveSchedule(entries.map(function (x) {
          return x.id === e.id ? Object.assign({}, x, { enabled: !x.enabled }) : x;
        }));
      });
      var del = document.createElement("button");
      del.type = "button";
      del.textContent = "Удалить";
      del.addEventListener("click", function () {
        saveSchedule(entries.filter(function (x) { return x.id !== e.id; }));
      });
      row.appendChild(tg); row.appendChild(del);
      li.appendChild(what); li.appendChild(when); li.appendChild(row);
      ul.appendChild(li);
    });
  }
  // Resolves true only if the server accepted the list.
  function saveSchedule(list) {
    if (!scheduleLoaded) return Promise.resolve(false);
    return api("PUT", "/api/schedule", list).then(function (saved) {
      entries = saved; setError(""); renderSchedule();
      return true;
    }).catch(function (e) {
      if (e.message !== "unauthorized") setError(e instanceof TypeError ? "Нет связи с сервером" : e.message);
      return false;
    });
  }
  function loadSchedule() {
    return api("GET", "/api/schedule").then(function (l) {
      entries = l; scheduleLoaded = true; setError(""); renderSchedule();
    }).catch(function (e) {
      if (e.message === "unauthorized") return;
      scheduleLoaded = false; renderSchedule();
    });
  }
  $("schedule-retry").addEventListener("click", loadSchedule);

  // Add form
  function buildDays() {
    var box = $("days");
    DAYS.forEach(function (d) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "day";
      b.textContent = d[1];
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () {
        selectedDays[d[0]] = !selectedDays[d[0]];
        b.setAttribute("aria-pressed", selectedDays[d[0]] ? "true" : "false");
      });
      box.appendChild(b);
    });
  }
  function resetAddForm() {
    selectedDays = {};
    Array.prototype.forEach.call(document.querySelectorAll(".day"), function (b) {
      b.setAttribute("aria-pressed", "false");
    });
    addOn = true;
    $("add-action").textContent = "Включить";
    $("add-action").setAttribute("aria-pressed", "true");
    $("add-temp").value = "";
  }
  $("add-open").addEventListener("click", function () {
    if (!scheduleLoaded) return;
    $("add-form").hidden = false;
    $("add-open").hidden = true;
  });
  $("add-cancel").addEventListener("click", function () {
    $("add-form").hidden = true;
    $("add-open").hidden = false;
    resetAddForm();
  });
  $("add-action").addEventListener("click", function () {
    addOn = !addOn;
    this.textContent = addOn ? "Включить" : "Выключить";
    this.setAttribute("aria-pressed", addOn ? "true" : "false");
  });
  $("add-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var days = DAYS.map(function (d) { return d[0]; }).filter(function (d) { return selectedDays[d]; });
    if (!days.length) { setError("Выберите дни"); return; }
    var action = { on: addOn };
    var tv = $("add-temp").value.trim().replace(",", ".");
    if (addOn && tv !== "") {
      var t = Number(tv);
      if (!(t >= MIN && t <= MAX)) { setError("Температура: от " + MIN + " до " + MAX); return; }
      action.temp = Math.round(t * 2) / 2;
    }
    var id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
    var entry = { id: id, days: days, time: $("add-time").value, action: action, enabled: true };
    saveSchedule(entries.concat([entry])).then(function (ok) {
      if (!ok) return;
      $("add-form").hidden = true;
      $("add-open").hidden = false;
      resetAddForm();
    });
  });


  // Tabs and electricity cost estimate
  var tab = "control";
  var tariffDirty = false;
  function showTab(t) {
    tab = t;
    $("tab-control").hidden = t !== "control";
    $("tab-energy").hidden = t !== "energy";
    $("tab-btn-control").setAttribute("aria-pressed", String(t === "control"));
    $("tab-btn-energy").setAttribute("aria-pressed", String(t === "energy"));
    window.scrollTo(0, 0);
    if (t === "energy") loadEnergy();
  }
  $("tab-btn-control").addEventListener("click", function () { showTab("control"); });
  $("tab-btn-energy").addEventListener("click", function () { showTab("energy"); });

  function zl(n) { return n === null || n === undefined ? "–" : n.toFixed(2).replace(".", ",") + " zł"; }
  function kwhText(n) { return n.toFixed(2).replace(".", ",") + " кВт·ч"; }
  function durText(min) { var h = Math.floor(min / 60), m = min % 60; return (h ? h + " ч " : "") + m + " мин"; }
  function dayLabel(iso) { return iso.slice(8, 10) + "." + iso.slice(5, 7); }

  function renderEnergy(e) {
    $("e-hour").textContent = e.perHour === null ? "укажите тариф" : zl(e.perHour);
    $("e-today-cost").textContent = e.tariff === null ? kwhText(e.today.kwh) : zl(e.today.cost);
    $("e-today-kwh").textContent = (e.tariff === null ? "" : kwhText(e.today.kwh) + " · ") + "нагрев " + durText(e.today.minutes);
    $("e-month-cost").textContent = e.tariff === null ? kwhText(e.month.kwh) : zl(e.month.cost);
    $("e-month-kwh").textContent = (e.tariff === null ? "" : kwhText(e.month.kwh) + " · ") + "нагрев " + durText(e.month.minutes);
    var ul = $("e-days");
    while (ul.firstChild) ul.removeChild(ul.firstChild);
    e.days.forEach(function (d) {
      var li = document.createElement("li");
      var l = document.createElement("span"); l.className = "d"; l.textContent = dayLabel(d.date);
      var r = document.createElement("span");
      var c = document.createElement("span"); c.className = "c"; c.textContent = e.tariff === null ? kwhText(d.kwh) : zl(d.cost);
      r.appendChild(c);
      if (e.tariff !== null) { var k = document.createElement("span"); k.className = "k"; k.textContent = kwhText(d.kwh); r.appendChild(k); }
      li.appendChild(l); li.appendChild(r); ul.appendChild(li);
    });
    if (!tariffDirty) $("e-tariff").value = e.tariff === null ? "" : String(e.tariff).replace(".", ",");
    $("e-note").textContent = "Оценка: время нагрева × " + e.watts + " Вт. Панель сама не считает энергию, замер раз в 5 минут.";
  }

  function loadEnergy() {
    return guard(api("GET", "/api/energy").then(function (e) { setError(""); renderEnergy(e); }));
  }

  $("e-tariff").addEventListener("input", function () { tariffDirty = true; });
  $("e-tariff-save").addEventListener("click", function () {
    var v = $("e-tariff").value.trim().replace(",", ".");
    var t = v === "" ? null : Number(v);
    if (t !== null && !(t >= 0 && t <= 1000)) { setError("Тариф: число от 0 до 1000"); return; }
    guard(api("PUT", "/api/energy/tariff", { tariff: t }).then(function () {
      tariffDirty = false; setError(""); return loadEnergy();
    }));
  });

  // Login
  $("login-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var pw = $("password").value;
    if (!pw) return;
    localStorage.setItem(KEY, pw);
    start();
  });

  function start() {
    if (!password()) { showLogin(""); return; }
    showApp();
    loadState(); loadTimer(); loadSchedule();
  }

  buildDays();
  start();
  setInterval(function () { if ($("app").hidden) return; if (pendingTemp === null) loadState(); loadTimer(); if (!scheduleLoaded) loadSchedule(); if (tab === "energy") loadEnergy(); }, 15000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && !$("app").hidden) { loadState(); loadTimer(); loadSchedule(); }
  });
})();
