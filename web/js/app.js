import {
  seedState, addDays, todayStr, dayName, formatDate, formatTime, slotsForDate,
  searchContacts, metrics, analytics, cancelAppointment, upsertContact,
} from "./db.js";
import { createAgent } from "./agent.js";

const STORAGE_KEY = "voice-agent-demo-v1";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let state;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  state = saved && saved.version === 1 ? saved : seedState();
} catch { state = seedState(); }

function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } }
save();

let agent = createAgent(state, { onChange: () => { save(); renderAll(); } });
let selectedDate = addDays(todayStr(), 1);
if (dayName(selectedDate) === "Sunday") selectedDate = addDays(selectedDate, 1);
let selectedSlot = null; // {date, time, label}
let currentContact = state.contacts[0] || null;
let callSeconds = 24;
let callActive = true;
let onHold = false;
let muted = false;
let editingContactId = null;

// ---------- navigation ----------
const TITLES = { dashboard: "Dashboard", calls: "Calls", calendar: "Calendar", contacts: "Contacts", analytics: "Analytics", settings: "Settings" };
function show(view) {
  $$(".view").forEach((el) => { el.hidden = el.dataset.view !== view; });
  $$("[data-nav]").forEach((b) => b.classList.toggle("active", b.dataset.nav === view));
  $("#pageTitle").textContent = TITLES[view];
  renderAll();
}
$$("[data-nav]").forEach((b) => b.addEventListener("click", () => show(b.dataset.nav)));
$$("[data-goto]").forEach((b) => b.addEventListener("click", () => show(b.dataset.goto)));
$("#calBookBtn").addEventListener("click", () => show("calls"));

// ---------- speech ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
$("#speechNote").textContent = Recognition
  ? "Voice input uses your browser speech recognition. Text input always works."
  : "Speech recognition is not available in this browser. Text input works, and replies can still be spoken.";
$("#voiceNote").textContent = "speechSynthesis" in window
  ? "Speech synthesis is available in this browser."
  : "Speech synthesis is not available in this browser. Replies stay as text.";

function speak(text) {
  if (!state.settings.voiceReplies || muted || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = Number(state.settings.rate) || 1;
  const voice = window.speechSynthesis.getVoices().find((v) => v.name === state.settings.voiceName);
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
}

let recognition = null;
$("#micBtn").addEventListener("click", () => {
  if (!Recognition) { $("#agentStatus").textContent = "Speech recognition unavailable here. Please type instead."; return; }
  if (recognition) { recognition.stop(); return; }
  recognition = new Recognition();
  recognition.lang = "en-GB";
  recognition.interimResults = false;
  $("#micBtn").classList.add("listening");
  $("#agentStatus").textContent = "Listening... speak now.";
  recognition.onresult = (e) => {
    const text = e.results[0][0].transcript;
    $("#messageInput").value = text;
    sendMessage(text);
  };
  recognition.onerror = () => { $("#agentStatus").textContent = "Microphone error or permission denied. Please type instead."; };
  recognition.onend = () => { recognition = null; $("#micBtn").classList.remove("listening"); };
  recognition.start();
});

// ---------- transcript and call ----------
function fmtTimer(sec) {
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}
function addBubble(who, text) {
  const div = document.createElement("div");
  div.className = "bubble " + (who === "Caller" ? "caller" : "agent");
  div.innerHTML = `<span class="who">${esc(who)}</span>${esc(text)}<span class="when">${fmtTimer(callSeconds)}</span>`;
  $("#transcript").appendChild(div);
  $("#transcript").scrollTop = $("#transcript").scrollHeight;
}

function sendMessage(text) {
  const clean = String(text || "").trim();
  if (!clean) return;
  if (!callActive) startCall();
  addBubble("Caller", clean);
  $("#messageInput").value = "";
  $("#agentStatus").textContent = "AI is thinking...";
  const result = agent.handle(clean);
  setTimeout(() => {
    addBubble(state.settings.agentName + " (AI)", result.reply);
    $("#agentStatus").textContent = muted ? "Muted. AI replies are text only." : "AI is listening...";
    speak(result.reply);
    if (result.contact) currentContact = result.contact;
    if (result.appointment) {
      selectedDate = result.appointment.date;
      selectedSlot = { date: result.appointment.date, time: result.appointment.time, label: "Just booked" };
    }
    save();
    renderAll();
  }, 260);
}

$("#composer").addEventListener("submit", (e) => { e.preventDefault(); sendMessage($("#messageInput").value); });
$$("#chips .chip").forEach((c) => c.addEventListener("click", () => sendMessage(c.textContent)));

setInterval(() => {
  if (callActive && !onHold) { callSeconds++; $("#callTimer").textContent = fmtTimer(callSeconds); }
}, 1000);

// waveform
const wave = $("#waveform");
const bars = [];
for (let i = 0; i < 56; i++) { const s = document.createElement("span"); wave.appendChild(s); bars.push(s); }
setInterval(() => {
  const active = callActive && !onHold && !muted;
  bars.forEach((b, i) => {
    const base = Math.sin(i / 4.2) * 26 + Math.sin(i / 1.7) * 14 + 44;
    b.style.height = (active ? Math.max(5, base + Math.random() * 34) : 7) + "px";
  });
  wave.classList.toggle("paused", !active);
}, 190);

// call controls
$("#muteBtn").addEventListener("click", () => {
  muted = !muted;
  $("#muteBtn").setAttribute("aria-pressed", String(muted));
  if (muted && "speechSynthesis" in window) window.speechSynthesis.cancel();
  $("#agentStatus").textContent = muted ? "Muted. AI replies are text only." : "AI is listening...";
});
$("#holdBtn").addEventListener("click", () => {
  onHold = !onHold;
  $("#holdBtn").setAttribute("aria-pressed", String(onHold));
  $("#callBadge").textContent = onHold ? "ON HOLD" : "LIVE CALL";
  $("#agentStatus").textContent = onHold ? "Call on hold. Timer paused." : "AI is listening...";
});
const keypad = $("#keypad");
"123456789*0#".split("").forEach((k) => {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = k; b.setAttribute("aria-label", "Key " + k);
  b.addEventListener("click", () => { $("#messageInput").value += k; $("#messageInput").focus(); });
  keypad.appendChild(b);
});
$("#keypadBtn").addEventListener("click", () => {
  keypad.hidden = !keypad.hidden;
  $("#keypadBtn").setAttribute("aria-pressed", String(!keypad.hidden));
});
function startCall() {
  callActive = true; onHold = false; callSeconds = 0;
  agent = createAgent(state, { onChange: () => { save(); renderAll(); } });
  $("#callBadge").textContent = "LIVE CALL";
  $("#callTitle").textContent = "Incoming Call";
  $("#endLabel").textContent = "End Call";
  $("#transcript").innerHTML = "";
  addBubble(state.settings.agentName + " (AI)", state.settings.greeting);
  $("#agentStatus").textContent = "AI is listening...";
}
$("#endBtn").addEventListener("click", () => {
  if (!callActive) { startCall(); return; }
  callActive = false;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  $("#callBadge").textContent = "CALL ENDED";
  $("#callTitle").textContent = "Call ended";
  $("#endLabel").textContent = "New Call";
  $("#agentStatus").textContent = "Call ended. Press New Call to start again.";
  addBubble(state.settings.agentName + " (AI)", "Call ended. Any confirmed booking is saved in Calendar and Contacts.");
  state.callLog.push({ id: "call-" + (++state.counters.call), date: todayStr(), intent: "call", outcome: "answered", durationSec: callSeconds });
  save(); renderAll();
});

// ---------- booking panel ----------
function renderSlots() {
  const strip = $("#dateStrip");
  strip.innerHTML = "";
  $("#slotMonth").textContent = new Date(selectedDate + "T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  for (let i = 0; i < 7; i++) {
    const date = addDays(todayStr(), i);
    const d = new Date(date + "T12:00:00");
    const b = document.createElement("button");
    b.type = "button";
    b.className = date === selectedDate ? "selected" : "";
    b.disabled = dayName(date) === "Sunday";
    b.setAttribute("aria-label", formatDate(date));
    b.innerHTML = `<span class="dow">${dayName(date).slice(0, 3).toUpperCase()}</span><span class="dom">${d.getDate()}</span>`;
    b.addEventListener("click", () => { selectedDate = date; renderSlots(); });
    strip.appendChild(b);
  }
  const grid = $("#slotGrid");
  grid.innerHTML = "";
  const slots = slotsForDate(state, selectedDate);
  if (!slots.length) { grid.innerHTML = `<p class="muted">Closed on ${esc(dayName(selectedDate))}.</p>`; return; }
  for (const slot of slots) {
    const b = document.createElement("button");
    b.type = "button";
    const isSelected = selectedSlot && selectedSlot.date === slot.date && selectedSlot.time === slot.time;
    b.className = "slot" + (isSelected ? " selected" : "");
    b.disabled = slot.taken && !isSelected;
    b.dataset.time = slot.time;
    b.innerHTML = esc(formatTime(slot.time)) + (isSelected ? `<small>${esc(selectedSlot.label || "Selected")}</small>` : slot.taken ? "<small>Booked</small>" : "");
    b.addEventListener("click", () => {
      selectedSlot = { date: slot.date, time: slot.time, label: "Selected" };
      if (!callActive) startCall();
      const reply = agent.setSlot(slot.date, slot.time);
      addBubble(state.settings.agentName + " (AI)", reply);
      speak(reply);
      renderAll();
    });
    grid.appendChild(b);
  }
}

function initials(name) {
  return String(name || "?").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}
function renderContactCard() {
  const p = agent.pending;
  const c = currentContact || {};
  const name = p.name || c.name || "Unknown caller";
  const phone = p.phone || c.phone || "(415) 555-0137";
  const email = p.email || c.email || "Not captured yet";
  const status = callActive ? "Live Call" : (c.status || "New Lead");
  $("#callerNumber").textContent = phone;
  $("#contactCard").innerHTML = `
    <div class="contact-main">
      <div class="contact-avatar">${esc(initials(name))}</div>
      <div class="contact-grid">
        <div><strong>${esc(name)}</strong><br><span class="muted small">&#9742; ${esc(phone)}</span><br><span class="muted small">&#9993; ${esc(email)}</span><br><span class="badge lead">${esc(c.status || "New Lead")}</span></div>
        <div><span class="muted small">Status</span><br><span class="badge">${esc(status)}</span><br><span class="muted small">Source</span><br>${esc(c.source || "AI Receptionist")}<br><span class="muted small">First Contact</span><br>${esc(c.createdAt ? formatDate(c.createdAt) : formatDate(todayStr()))}</div>
      </div>
    </div>`;
}

// ---------- other views ----------
function metricCards(m) {
  return [
    [m.callsToday, "Calls today (seeded log)"],
    [m.upcoming, "Upcoming appointments"],
    [m.contacts, "Contacts"],
    [m.conversion + "%", "Calls ending in a booking"],
  ].map(([v, l]) => `<div class="metric"><div class="value">${esc(v)}</div><div class="label">${esc(l)}</div></div>`).join("");
}
function renderDashboard() {
  const m = metrics(state);
  $("#metrics").innerHTML = metricCards(m);
  $("#analyticsMetrics").innerHTML = metricCards(m) ;
  const upcoming = state.appointments.filter((a) => a.status === "booked" && a.date >= todayStr())
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 6);
  $("#upcomingList").innerHTML = upcoming.length ? upcoming.map((a) =>
    `<div class="row"><div><strong>${esc(a.serviceName)}</strong><br><span class="muted small">${esc(a.contactName)}, ${esc(formatDate(a.date))} at ${esc(formatTime(a.time))}</span></div><span class="badge">Booked</span></div>`).join("")
    : `<p class="muted">No upcoming appointments. Book one in the live call.</p>`;
  $("#serviceList").innerHTML = state.services.map((s) =>
    `<div class="row"><div><strong>${esc(s.name)}</strong><br><span class="muted small">${esc(s.description)}</span></div><strong>&pound;${s.price}</strong></div>`).join("");
  $("#businessLine").textContent = `${state.business.name}, fictional demo business, ${state.business.phone}`;
}
function renderCalendar() {
  let html = "";
  for (let i = 0; i < 7; i++) {
    const date = addDays(todayStr(), i);
    const dayAppts = state.appointments.filter((a) => a.date === date && a.status === "booked")
      .sort((a, b) => a.time.localeCompare(b.time));
    const free = slotsForDate(state, date).filter((s) => !s.taken).length;
    html += `<div class="cal-day"><h3>${esc(formatDate(date))} <span class="muted small">${dayName(date) === "Sunday" ? "Closed" : free + " free slots"}</span></h3>`;
    html += dayAppts.length ? dayAppts.map((a) =>
      `<div class="row"><div><strong>${esc(formatTime(a.time))}</strong> ${esc(a.serviceName)}<br><span class="muted small">${esc(a.contactName)}, via ${esc(a.source)}</span></div><button class="btn small-btn" data-cancel="${esc(a.id)}">Cancel</button></div>`).join("")
      : `<p class="muted small">No appointments.</p>`;
    html += "</div>";
  }
  $("#calendarList").innerHTML = html;
  $$("#calendarList [data-cancel]").forEach((b) => b.addEventListener("click", () => {
    cancelAppointment(state, b.dataset.cancel); save(); renderAll();
  }));
}
function renderContacts() {
  const list = searchContacts(state, $("#contactSearch").value);
  $("#contactList").innerHTML = list.length ? list.map((c) => `
    <div class="row"><div class="contact-main"><div class="contact-avatar">${esc(initials(c.name))}</div>
    <div><strong>${esc(c.name)}</strong> <span class="badge ${c.status === "New Lead" ? "lead" : ""}">${esc(c.status)}</span><br>
    <span class="muted small">${esc(c.phone || "No phone")}, ${esc(c.email || "No email")}, via ${esc(c.source)}${c.notes ? ", " + esc(c.notes) : ""}</span></div></div>
    <div><button class="btn small-btn" data-edit="${esc(c.id)}">Edit</button> <button class="btn small-btn" data-delete="${esc(c.id)}">Delete</button></div></div>`).join("")
    : `<p class="muted">No contacts match that search.</p>`;
  $$("#contactList [data-delete]").forEach((b) => b.addEventListener("click", () => {
    state.contacts = state.contacts.filter((c) => c.id !== b.dataset.delete); save(); renderAll();
  }));
  $$("#contactList [data-edit]").forEach((b) => b.addEventListener("click", () => {
    const c = state.contacts.find((x) => x.id === b.dataset.edit);
    if (!c) return;
    editingContactId = c.id;
    const f = $("#contactForm");
    f.name.value = c.name; f.phone.value = c.phone; f.email.value = c.email; f.notes.value = c.notes || "";
    $("#contactSubmit").textContent = "Save contact";
    $("#contactCancelEdit").hidden = false;
  }));
}
$("#contactSearch").addEventListener("input", renderContacts);
$("#contactCancelEdit").addEventListener("click", () => {
  editingContactId = null; $("#contactForm").reset();
  $("#contactSubmit").textContent = "Add contact"; $("#contactCancelEdit").hidden = true;
});
$("#contactForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const data = { name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), notes: f.notes.value.trim(), source: "Manual" };
  if (editingContactId) {
    const c = state.contacts.find((x) => x.id === editingContactId);
    if (c) Object.assign(c, data);
  } else {
    const { contact } = upsertContact(state, data);
    currentContact = contact;
  }
  editingContactId = null; f.reset();
  $("#contactSubmit").textContent = "Add contact"; $("#contactCancelEdit").hidden = true;
  save(); renderAll();
});
function barRow(label, value, max, lightValue) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  const lightPct = max && lightValue != null ? Math.round((lightValue / max) * 100) : null;
  return `<div class="bar-row"><span>${esc(label)}</span><div class="bar-track">${lightPct != null ? `<div class="bar-fill light" style="width:${pct}%"></div><div class="bar-fill" style="width:${lightPct}%"></div>` : `<div class="bar-fill" style="width:${pct}%"></div>`}</div><strong>${value}</strong></div>`;
}
function renderAnalytics() {
  const a = analytics(state);
  const maxCalls = Math.max(1, ...a.days.map((d) => d.calls));
  $("#callsChart").innerHTML = a.days.map((d) => barRow(d.label + " " + d.date.slice(8), d.calls, maxCalls, d.booked)).join("");
  const maxSvc = Math.max(1, ...a.byService.map((s) => s.count));
  $("#serviceChart").innerHTML = a.byService.map((s) => barRow(s.name, s.count, maxSvc)).join("");
  const intents = Object.entries(a.byIntent).sort((x, y) => y[1] - x[1]);
  const maxIntent = Math.max(1, ...intents.map(([, v]) => v));
  $("#intentChart").innerHTML = intents.map(([k, v]) => barRow(k, v, maxIntent)).join("");
}

// ---------- settings ----------
function renderSettings() {
  const f = $("#businessForm");
  f.name.value = state.business.name; f.phone.value = state.business.phone;
  f.email.value = state.business.email; f.address.value = state.business.address;
  f.agentName.value = state.settings.agentName; f.greeting.value = state.settings.greeting;
  $("#voiceToggle").checked = Boolean(state.settings.voiceReplies);
  $("#rateRange").value = state.settings.rate;
  $("#rateLabel").textContent = Number(state.settings.rate).toFixed(2) + "x";
  if ("speechSynthesis" in window) {
    const voices = window.speechSynthesis.getVoices();
    const sel = $("#voiceSelect");
    const current = state.settings.voiceName;
    sel.innerHTML = `<option value="">Browser default</option>` + voices.map((v) =>
      `<option value="${esc(v.name)}" ${v.name === current ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("");
  }
}
$("#businessForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  state.business.name = f.name.value.trim() || state.business.name;
  state.business.phone = f.phone.value.trim();
  state.business.email = f.email.value.trim();
  state.business.address = f.address.value.trim();
  state.settings.agentName = f.agentName.value.trim() || "Ava";
  state.settings.greeting = f.greeting.value.trim() || state.settings.greeting;
  $("#settingsSaved").textContent = "Saved to this browser.";
  save(); renderAll();
});
$("#voiceToggle").addEventListener("change", (e) => { state.settings.voiceReplies = e.target.checked; save(); });
$("#voiceSelect").addEventListener("change", (e) => { state.settings.voiceName = e.target.value; save(); });
$("#rateRange").addEventListener("input", (e) => {
  state.settings.rate = Number(e.target.value);
  $("#rateLabel").textContent = state.settings.rate.toFixed(2) + "x"; save();
});
$("#voiceTest").addEventListener("click", () => {
  const was = state.settings.voiceReplies;
  state.settings.voiceReplies = true;
  speak(state.settings.greeting);
  state.settings.voiceReplies = was;
});
$("#resetBtn").addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  state = seedState();
  selectedSlot = null;
  currentContact = state.contacts[0];
  save(); startCall(); renderAll();
  $("#settingsSaved").textContent = "Demo data reset.";
});
if ("speechSynthesis" in window) window.speechSynthesis.onvoiceschanged = renderSettings;

function renderAll() {
  renderDashboard(); renderSlots(); renderContactCard();
  renderCalendar(); renderContacts(); renderAnalytics(); renderSettings();
}

// first paint: match the reference, a live call with the caller asking to book
addBubble("Caller", "I'd like to book a consultation.");
addBubble(state.settings.agentName + " (AI)", "Of course. " + "What day would you like the Consultation? You can say today, tomorrow, or a weekday, or pick a slot on the right.");
agent.handle("I would like to book a consultation");
$("#callTimer").textContent = fmtTimer(callSeconds);
renderAll();
