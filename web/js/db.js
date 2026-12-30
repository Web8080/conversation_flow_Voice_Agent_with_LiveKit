// Seeded fictional business database and retrieval layer.
// No real business, customer, or patient data. All names are invented,
// emails use example.com and phone numbers use the 555 range.

export const SLOT_TIMES = ["09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00", "17:00"];

export function isoDate(d) {
  const x = new Date(d);
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const day = String(x.getDate()).padStart(2, "0");
  return `${x.getFullYear()}-${m}-${day}`;
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr + "T12:00:00");
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

export function todayStr(now = new Date()) {
  return isoDate(now);
}

export function formatTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatDate(dateStr) {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function dayName(dateStr) {
  return new Date(dateStr + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long" });
}

export function seedState(now = new Date()) {
  const today = todayStr(now);
  const business = {
    name: "Northgate Dental Studio",
    tagline: "Fictional demo business",
    phone: "(415) 555-0100",
    email: "hello@northgate-dental.example.com",
    address: "12 Demo Lane, Example Town",
    hours: {
      Monday: "9:00 AM to 6:00 PM",
      Tuesday: "9:00 AM to 6:00 PM",
      Wednesday: "9:00 AM to 6:00 PM",
      Thursday: "9:00 AM to 6:00 PM",
      Friday: "9:00 AM to 6:00 PM",
      Saturday: "9:00 AM to 2:00 PM",
      Sunday: "Closed",
    },
    policies: {
      cancellation: "Please give at least 24 hours notice to cancel or move an appointment. Late cancellations may be charged 50 percent of the appointment fee.",
      late: "If you are more than 10 minutes late we may need to shorten or rebook your appointment.",
      payment: "We accept card and contactless payment at the studio. Payment is due at the appointment.",
      insurance: "We are a private studio in this demo and do not bill insurers directly. We can provide an itemised receipt.",
      parking: "There is a public car park two minutes walk from the studio in this fictional example.",
      accessibility: "The studio entrance in this fictional example is step free.",
    },
  };

  const services = [
    { id: "consultation", name: "Consultation", price: 45, durationMin: 30, keywords: ["consultation", "consult", "check up", "checkup", "examination", "exam"], description: "Examination, discussion of options, and a written treatment plan." },
    { id: "hygiene", name: "Hygiene Clean", price: 70, durationMin: 45, keywords: ["hygiene", "clean", "cleaning", "scale", "polish"], description: "Scale, polish, and oral hygiene advice with a hygienist." },
    { id: "whitening", name: "Teeth Whitening", price: 299, durationMin: 60, keywords: ["whitening", "whiten", "bleaching"], description: "In studio whitening session including shade assessment." },
    { id: "emergency", name: "Emergency Appointment", price: 85, durationMin: 30, keywords: ["emergency", "pain", "toothache", "broken tooth", "urgent"], description: "Same day assessment for pain or a broken tooth, where a slot is free." },
    { id: "implants", name: "Implant Assessment", price: 95, durationMin: 45, keywords: ["implant", "implants"], description: "Assessment and discussion of implant options and costs." },
    { id: "children", name: "Children Check Up", price: 35, durationMin: 20, keywords: ["child", "children", "kids", "kid"], description: "Gentle check up for patients under 16." },
  ];

  const staff = [
    { id: "s1", name: "Dr Amara Reed", role: "Principal Dentist", days: "Monday to Thursday" },
    { id: "s2", name: "Dr Tom Ellery", role: "Dentist", days: "Tuesday to Friday" },
    { id: "s3", name: "Priya Nair", role: "Dental Hygienist", days: "Monday, Wednesday, Friday, Saturday" },
    { id: "s4", name: "Sam Whitaker", role: "Reception Lead", days: "Monday to Saturday" },
  ];

  const faqs = [
    { id: "f1", q: "Do I need a referral?", a: "No. You can book a consultation directly with us.", keywords: ["referral", "refer"] },
    { id: "f2", q: "How long is a consultation?", a: "A consultation is 30 minutes and costs 45 pounds.", keywords: ["how long", "duration", "long does"] },
    { id: "f3", q: "Do you see children?", a: "Yes. A children check up is 35 pounds for 20 minutes for patients under 16.", keywords: ["children", "child", "kids"] },
    { id: "f4", q: "What if I am in pain?", a: "Book an emergency appointment for 85 pounds. If you have swelling, fever, or trouble breathing, seek urgent medical care first.", keywords: ["pain", "toothache", "swelling", "emergency"] },
    { id: "f5", q: "Can I cancel or move my appointment?", a: "Yes, with at least 24 hours notice. Late cancellations may be charged 50 percent of the fee.", keywords: ["cancel", "move", "reschedule", "change my appointment"] },
    { id: "f6", q: "How do I pay?", a: "Card and contactless payment at the studio, due at the appointment.", keywords: ["pay", "payment", "card", "cash"] },
    { id: "f7", q: "Where are you?", a: "12 Demo Lane, Example Town. This is a fictional address for the demo.", keywords: ["where", "address", "location", "directions"] },
    { id: "f8", q: "Is there parking?", a: "Yes, a public car park is two minutes walk away in this fictional example.", keywords: ["parking", "park", "car"] },
  ];

  const contacts = [
    { id: "c1", name: "James Kirk", phone: "(415) 555-0137", email: "james.kirk@example.com", status: "New Lead", source: "AI Receptionist", notes: "Asked about a consultation.", createdAt: today },
    { id: "c2", name: "Maya Chen", phone: "(415) 555-0142", email: "maya.chen@example.com", status: "Patient", source: "AI Receptionist", notes: "Prefers morning slots.", createdAt: addDays(today, -6) },
    { id: "c3", name: "Owen Doyle", phone: "(415) 555-0159", email: "owen.doyle@example.com", status: "Patient", source: "Walk in", notes: "", createdAt: addDays(today, -12) },
    { id: "c4", name: "Lena Fischer", phone: "(415) 555-0173", email: "lena.fischer@example.com", status: "New Lead", source: "AI Receptionist", notes: "Interested in whitening.", createdAt: addDays(today, -2) },
  ];

  const appointments = [
    { id: "a1", contactId: "c2", contactName: "Maya Chen", serviceId: "hygiene", serviceName: "Hygiene Clean", date: addDays(today, 1), time: "10:00", status: "booked", source: "AI Receptionist" },
    { id: "a2", contactId: "c3", contactName: "Owen Doyle", serviceId: "consultation", serviceName: "Consultation", date: addDays(today, 1), time: "14:00", status: "booked", source: "AI Receptionist" },
    { id: "a3", contactId: "c4", contactName: "Lena Fischer", serviceId: "whitening", serviceName: "Teeth Whitening", date: addDays(today, 2), time: "11:00", status: "booked", source: "Phone" },
    { id: "a4", contactId: "c2", contactName: "Maya Chen", serviceId: "consultation", serviceName: "Consultation", date: addDays(today, -3), time: "09:00", status: "completed", source: "AI Receptionist" },
  ];

  // Seeded call log for analytics. Counts only, no recordings.
  const callLog = [];
  const intents = ["booking", "hours", "price", "booking", "faq", "booking", "price"];
  for (let i = 6; i >= 0; i--) {
    const count = [9, 12, 8, 14, 11, 6, 5][6 - i];
    for (let j = 0; j < count; j++) {
      callLog.push({
        id: `call-${i}-${j}`,
        date: addDays(today, -i),
        intent: intents[(j + i) % intents.length],
        outcome: j % 3 === 0 ? "booked" : "answered",
        durationSec: 45 + ((j * 37 + i * 13) % 180),
      });
    }
  }

  return {
    version: 1,
    business,
    services,
    staff,
    faqs,
    contacts,
    appointments,
    callLog,
    settings: { voiceReplies: true, voiceName: "", rate: 1, agentName: "Ava", greeting: "Hello, Northgate Dental Studio. This is Ava, the AI receptionist. How can I help?" },
    counters: { contact: 100, appointment: 100, call: 1000 },
  };
}

export function slotsForDate(state, dateStr) {
  const day = dayName(dateStr);
  if (day === "Sunday") return [];
  const times = day === "Saturday" ? SLOT_TIMES.filter((t) => t < "14:00") : SLOT_TIMES;
  return times.map((time) => ({
    date: dateStr,
    time,
    taken: state.appointments.some((a) => a.date === dateStr && a.time === time && a.status === "booked"),
  }));
}

export function isSlotFree(state, dateStr, time) {
  const slot = slotsForDate(state, dateStr).find((s) => s.time === time);
  return Boolean(slot && !slot.taken);
}

export function findService(state, text) {
  const t = " " + String(text || "").toLowerCase() + " ";
  let best = null;
  let bestLen = 0;
  for (const s of state.services) {
    for (const k of s.keywords) {
      if (t.includes(k) && k.length > bestLen) { best = s; bestLen = k.length; }
    }
    if (t.includes(s.name.toLowerCase()) && s.name.length > bestLen) { best = s; bestLen = s.name.length; }
  }
  return best;
}

export function searchFaq(state, text) {
  const t = String(text || "").toLowerCase();
  let best = null;
  let score = 0;
  for (const f of state.faqs) {
    let s = 0;
    for (const k of f.keywords) if (t.includes(k)) s += k.length;
    if (s > score) { score = s; best = f; }
  }
  return score > 0 ? best : null;
}

export function upsertContact(state, { name, phone, email, source = "AI Receptionist", notes = "" }) {
  const norm = (v) => String(v || "").replace(/\D/g, "");
  let contact = state.contacts.find((c) =>
    (email && c.email.toLowerCase() === String(email).toLowerCase()) ||
    (phone && norm(c.phone) && norm(c.phone) === norm(phone)));
  if (contact) {
    if (name) contact.name = name;
    if (phone) contact.phone = phone;
    if (email) contact.email = email;
    if (notes) contact.notes = notes;
    return { contact, created: false };
  }
  contact = {
    id: "c" + (++state.counters.contact),
    name: name || "Unknown caller",
    phone: phone || "",
    email: email || "",
    status: "New Lead",
    source,
    notes,
    createdAt: todayStr(),
  };
  state.contacts.unshift(contact);
  return { contact, created: true };
}

export function bookAppointment(state, { contact, service, date, time, source = "AI Receptionist" }) {
  if (!service) return { ok: false, error: "No service selected." };
  if (!date || !time) return { ok: false, error: "No date or time selected." };
  if (date < todayStr()) return { ok: false, error: "That date is in the past." };
  if (!slotsForDate(state, date).some((s) => s.time === time)) {
    return { ok: false, error: `We are not open for appointments at ${formatTime(time)} on ${dayName(date)}.` };
  }
  if (!isSlotFree(state, date, time)) {
    return { ok: false, error: `That slot is already booked. ${formatTime(time)} on ${formatDate(date)} is taken.` };
  }
  const appt = {
    id: "a" + (++state.counters.appointment),
    contactId: contact ? contact.id : "",
    contactName: contact ? contact.name : "Unknown caller",
    serviceId: service.id,
    serviceName: service.name,
    date,
    time,
    status: "booked",
    source,
  };
  state.appointments.push(appt);
  if (contact && contact.status === "New Lead") contact.status = "Patient";
  return { ok: true, appointment: appt };
}

export function cancelAppointment(state, id) {
  const a = state.appointments.find((x) => x.id === id);
  if (!a || a.status !== "booked") return { ok: false, error: "Appointment not found or not booked." };
  a.status = "cancelled";
  return { ok: true, appointment: a };
}

export function searchContacts(state, query) {
  const q = String(query || "").toLowerCase().trim();
  if (!q) return state.contacts;
  return state.contacts.filter((c) =>
    [c.name, c.phone, c.email, c.status, c.source].join(" ").toLowerCase().includes(q));
}

export function metrics(state, now = new Date()) {
  const today = todayStr(now);
  const booked = state.appointments.filter((a) => a.status === "booked");
  const callsToday = state.callLog.filter((c) => c.date === today).length;
  const bookedCalls = state.callLog.filter((c) => c.outcome === "booked").length;
  return {
    callsToday,
    totalCalls: state.callLog.length,
    upcoming: booked.filter((a) => a.date >= today).length,
    appointmentsToday: booked.filter((a) => a.date === today).length,
    contacts: state.contacts.length,
    newLeads: state.contacts.filter((c) => c.status === "New Lead").length,
    conversion: state.callLog.length ? Math.round((bookedCalls / state.callLog.length) * 100) : 0,
    revenueBooked: booked.reduce((sum, a) => {
      const s = state.services.find((x) => x.id === a.serviceId);
      return sum + (s ? s.price : 0);
    }, 0),
  };
}

export function analytics(state, now = new Date()) {
  const today = todayStr(now);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i);
    days.push({
      date,
      label: dayName(date).slice(0, 3),
      calls: state.callLog.filter((c) => c.date === date).length,
      booked: state.callLog.filter((c) => c.date === date && c.outcome === "booked").length,
    });
  }
  const byService = state.services.map((s) => ({
    name: s.name,
    count: state.appointments.filter((a) => a.serviceId === s.id && a.status !== "cancelled").length,
  })).sort((a, b) => b.count - a.count);
  const byIntent = {};
  for (const c of state.callLog) byIntent[c.intent] = (byIntent[c.intent] || 0) + 1;
  return { days, byService, byIntent };
}
