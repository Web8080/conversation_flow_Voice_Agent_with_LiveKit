// Local rule and retrieval agent. No network, no API key, no paid model.
// Answers only from the seeded business database in db.js. Deny by
// default: a booking is written only after the caller confirms a summary.
import {
  addDays, todayStr, dayName, formatDate, formatTime, slotsForDate,
  isSlotFree, findService, searchFaq, upsertContact, bookAppointment,
} from "./db.js";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function parseTime(text) {
  const t = String(text || "").toLowerCase();
  let m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (m) {
    let h = Number(m[1]) % 12;
    if (m[3] === "pm") h += 12;
    return `${String(h).padStart(2, "0")}:${m[2] || "00"}`;
  }
  m = t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m) return `${String(Number(m[1])).padStart(2, "0")}:${m[2]}`;
  if (/\bnoon\b/.test(t)) return "12:00";
  return null;
}

export function parseDate(text, now = new Date()) {
  const t = String(text || "").toLowerCase();
  const today = todayStr(now);
  if (/\btoday\b/.test(t)) return today;
  if (/\btomorrow\b/.test(t)) return addDays(today, 1);
  for (let i = 0; i < WEEKDAYS.length; i++) {
    if (new RegExp("\\b" + WEEKDAYS[i] + "\\b").test(t)) {
      const current = new Date(today + "T12:00:00").getDay();
      let delta = (i - current + 7) % 7;
      if (delta === 0) delta = 7; // a named weekday means the next one
      return addDays(today, delta);
    }
  }
  const m = t.match(/\b(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)\b/);
  if (m) {
    const months = ["january","february","march","april","may","june","july","august","september","october","november","december"];
    const d = new Date(now.getFullYear(), months.indexOf(m[2]), Number(m[1]), 12);
    let out = todayStr(d);
    if (out < today) out = todayStr(new Date(now.getFullYear() + 1, months.indexOf(m[2]), Number(m[1]), 12));
    return out;
  }
  return null;
}

export function parseEmail(text) {
  const m = String(text || "").match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  return m ? m[0] : null;
}

export function parsePhone(text) {
  const m = String(text || "").match(/(\(?\+?\d[\d\s()-]{7,}\d)/);
  if (!m) return null;
  const digits = m[1].replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  // Reject date and time fragments that look like numbers.
  if (/^\d{4}-\d{2}-\d{2}$/.test(m[1].trim())) return null;
  return m[1].trim();
}

export function parseName(text) {
  const t = String(text || "");
  let m = t.match(/my name is\s+([A-Za-z][A-Za-z'-]+(?:\s+[A-Za-z][A-Za-z'-]+){0,2})/i);
  if (!m) m = t.match(/\bi am\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/);
  if (!m) m = t.match(/\bname[:\s]+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/);
  if (!m) return null;
  const name = m[1].trim().replace(/\s+(and|phone|email)$/i, "");
  if (/^(book|booking|calling|here|looking|interested)$/i.test(name)) return null;
  return name.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

export function createAgent(state, { onChange = () => {}, now = () => new Date() } = {}) {
  const pending = { service: null, date: null, time: null, name: null, phone: null, email: null, awaitingConfirm: false };
  let lastBooking = null;
  let inBooking = false;

  function resetPending() {
    pending.service = null; pending.date = null; pending.time = null;
    pending.name = null; pending.phone = null; pending.email = null;
    pending.awaitingConfirm = false;
    inBooking = false;
  }

  function freeSlotsText(date) {
    const free = slotsForDate(state, date).filter((s) => !s.taken);
    if (!free.length) return `We have no free slots on ${formatDate(date)}.`;
    return `Free slots on ${formatDate(date)}: ${free.map((s) => formatTime(s.time)).join(", ")}.`;
  }

  function nextMissing() {
    if (!pending.service) return "Which service would you like? We offer " + state.services.map((s) => s.name).join(", ") + ".";
    if (!pending.date) return `What day would you like the ${pending.service.name}? You can say today, tomorrow, or a weekday.`;
    if (!pending.time) return freeSlotsText(pending.date) + " What time suits you?";
    if (!isSlotFree(state, pending.date, pending.time)) {
      const taken = `${formatTime(pending.time)} on ${formatDate(pending.date)} is already booked.`;
      pending.time = null;
      return taken + " " + freeSlotsText(pending.date) + " What time suits you?";
    }
    if (!pending.name) return "Can I take your full name?";
    if (!pending.phone && !pending.email) return "What is the best phone number or email for the booking confirmation?";
    pending.awaitingConfirm = true;
    return `Please confirm: ${pending.service.name} (${pending.service.durationMin} minutes, ${pending.service.price} pounds) on ${formatDate(pending.date)} at ${formatTime(pending.time)} for ${pending.name}. Say yes to book, or no to change it. Nothing is booked until you confirm.`;
  }

  function absorb(text) {
    const service = findService(state, text);
    if (service) pending.service = service;
    const date = parseDate(text, now());
    if (date) pending.date = date;
    const time = parseTime(text);
    if (time) pending.time = time;
    const email = parseEmail(text);
    if (email) pending.email = email;
    const phone = parsePhone(text);
    if (phone) pending.phone = phone;
    const name = parseName(text);
    if (name) pending.name = name;
  }

  function handle(rawText) {
    const text = String(rawText || "").trim();
    const t = text.toLowerCase();
    if (!text) return { reply: "I did not catch that. Could you say it again?", intent: "empty" };

    // Confirmation gate. This is the only path that writes a booking.
    if (pending.awaitingConfirm) {
      if (/^(yes|yeah|yep|confirm|confirmed|book it|go ahead|correct|that is right|that's right)\b/.test(t)) {
        const { contact, created } = upsertContact(state, {
          name: pending.name, phone: pending.phone || "", email: pending.email || "",
          notes: `Booked ${pending.service.name} via AI receptionist.`,
        });
        const result = bookAppointment(state, { contact, service: pending.service, date: pending.date, time: pending.time });
        if (!result.ok) {
          pending.awaitingConfirm = false;
          pending.time = null;
          onChange();
          return { reply: result.error + " " + freeSlotsText(pending.date), intent: "booking_conflict" };
        }
        lastBooking = result.appointment;
        state.callLog.push({ id: "call-" + (++state.counters.call), date: todayStr(now()), intent: "booking", outcome: "booked", durationSec: 90 });
        const summary = `Booked. ${result.appointment.serviceName} on ${formatDate(result.appointment.date)} at ${formatTime(result.appointment.time)} for ${contact.name}. ${created ? "I have created your contact record." : "I have updated your contact record."} A confirmation would be sent to ${pending.email || pending.phone}. Is there anything else?`;
        resetPending();
        onChange();
        return { reply: summary, intent: "booked", appointment: result.appointment, contact };
      }
      if (/^(no|nope|cancel|stop|change)\b/.test(t)) {
        pending.awaitingConfirm = false;
        return { reply: "No problem, nothing has been booked. Tell me what to change, for example a different day or time.", intent: "booking_declined" };
      }
      absorb(text);
      pending.awaitingConfirm = false;
      return { reply: nextMissing(), intent: "booking" };
    }

    if (/\b(cancel|stop|never mind|forget it)\b/.test(t) && (pending.service || pending.date)) {
      resetPending();
      return { reply: "Okay, I have cleared that booking request. Nothing was booked.", intent: "cancelled" };
    }

    const retrievalQuestion = /\b(hours|open|close|how much|price|cost)\b/.test(t) && !/\b(book|appointment)\b/.test(t);
    const wantsBooking = !retrievalQuestion && !/\b(cancel|reschedule)\b/.test(t) && (/\b(book|booking|appointment|schedule|reserve)\b/.test(t) || inBooking);
    if (wantsBooking) {
      inBooking = true;
      absorb(text);
      return { reply: nextMissing(), intent: "booking", pending: { ...pending } };
    }

    // Retrieval intents, answered only from the database.
    if (/\b(open|opening|hours|close|closing|when are you)\b/.test(t)) {
      const day = WEEKDAYS.find((d) => t.includes(d));
      if (day) {
        const name = day.charAt(0).toUpperCase() + day.slice(1);
        return { reply: `On ${name} we are open ${state.business.hours[name]}.`, intent: "hours" };
      }
      const h = state.business.hours;
      return { reply: `Our hours are Monday to Friday ${h.Monday}, Saturday ${h.Saturday}, and Sunday we are closed.`, intent: "hours" };
    }

    if (/\b(price|cost|how much|fee|charge)\b/.test(t)) {
      const service = findService(state, text);
      if (service) {
        return { reply: `${service.name} is ${service.price} pounds for ${service.durationMin} minutes. ${service.description}`, intent: "price" };
      }
      return { reply: "Our prices: " + state.services.map((s) => `${s.name} ${s.price} pounds`).join(", ") + ".", intent: "price" };
    }

    if (/\b(service|services|offer|treatment|treatments|do you do)\b/.test(t)) {
      return { reply: "We offer " + state.services.map((s) => `${s.name} (${s.price} pounds, ${s.durationMin} minutes)`).join(", ") + ".", intent: "services" };
    }

    if (/\b(staff|dentist|hygienist|who works|team)\b/.test(t)) {
      return { reply: "Our team: " + state.staff.map((s) => `${s.name}, ${s.role}, ${s.days}`).join("; ") + ".", intent: "staff" };
    }

    if (/\b(cancellation policy|cancel policy|late policy)\b/.test(t)) {
      return { reply: state.business.policies.cancellation, intent: "policy" };
    }
    if (/\b(insurance|insurer)\b/.test(t)) return { reply: state.business.policies.insurance, intent: "policy" };
    if (/\b(accessible|accessibility|wheelchair|step free)\b/.test(t)) return { reply: state.business.policies.accessibility, intent: "policy" };

    if (/\b(available|availability|free slots|slots|when can i)\b/.test(t)) {
      const date = parseDate(text, now()) || addDays(todayStr(now()), 1);
      return { reply: freeSlotsText(date), intent: "availability" };
    }

    if (/\b(hello|hi|hey|good morning|good afternoon)\b/.test(t)) {
      return { reply: state.settings.greeting, intent: "greeting" };
    }
    if (/\b(thank|thanks|bye|goodbye)\b/.test(t)) {
      return { reply: "You are welcome. Thank you for calling " + state.business.name + ".", intent: "closing" };
    }
    if (/\b(when is my appointment|am i booked|my booking)\b/.test(t)) {
      if (lastBooking) return { reply: `Your last booking in this call is ${lastBooking.serviceName} on ${formatDate(lastBooking.date)} at ${formatTime(lastBooking.time)}.`, intent: "lookup" };
      return { reply: "I do not have a booking from this call yet. Tell me your name and I can help you book.", intent: "lookup" };
    }

    const faq = searchFaq(state, text);
    if (faq) return { reply: faq.a, intent: "faq" };

    return {
      reply: "I can only answer from the studio information I have. I can help with opening hours, prices, services, availability, and booking an appointment. What would you like?",
      intent: "fallback",
    };
  }

  return {
    handle,
    pending,
    resetPending,
    setSlot(date, time) {
      pending.date = date;
      pending.time = time;
      if (!pending.service) pending.service = state.services[0];
      pending.awaitingConfirm = false;
      inBooking = true;
      return nextMissing();
    },
    get lastBooking() { return lastBooking; },
  };
}
