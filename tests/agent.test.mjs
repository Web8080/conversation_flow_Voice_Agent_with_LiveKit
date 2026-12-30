import { test } from "node:test";
import assert from "node:assert/strict";
import { seedState, slotsForDate, addDays, todayStr, isSlotFree, bookAppointment, upsertContact, searchContacts, metrics, analytics } from "../web/js/db.js";
import { createAgent, parseTime, parseDate, parseName, parsePhone, parseEmail } from "../web/js/agent.js";

// Fixed clock: Wednesday 30 December 2026, 10:00 local.
const NOW = new Date(2026, 11, 30, 10, 0, 0);
function fresh() {
  const state = seedState(NOW);
  const agent = createAgent(state, { now: () => NOW });
  return { state, agent };
}

test("parses times", () => {
  assert.equal(parseTime("at 2pm"), "14:00");
  assert.equal(parseTime("2:30 PM"), "14:30");
  assert.equal(parseTime("at 14:00"), "14:00");
  assert.equal(parseTime("9am"), "09:00");
  assert.equal(parseTime("no time here"), null);
});

test("parses dates relative to the clock", () => {
  assert.equal(parseDate("today", NOW), "2026-12-30");
  assert.equal(parseDate("tomorrow", NOW), "2026-12-31");
  assert.equal(parseDate("on Friday", NOW), "2027-01-01");
  assert.equal(parseDate("on Wednesday", NOW), "2027-01-06");
  assert.equal(parseDate("16 May", NOW), "2027-05-16");
  assert.equal(parseDate("someday", NOW), null);
});

test("parses name, phone, and email", () => {
  assert.equal(parseName("My name is James Kirk"), "James Kirk");
  assert.equal(parsePhone("call me on (415) 555-0137"), "(415) 555-0137");
  assert.equal(parseEmail("email james.kirk@example.com please"), "james.kirk@example.com");
  assert.equal(parsePhone("at 2pm tomorrow"), null);
});

test("answers hours from the database", () => {
  const { agent } = fresh();
  assert.match(agent.handle("What are your opening hours?").reply, /Monday to Friday 9:00 AM to 6:00 PM/);
  assert.match(agent.handle("Are you open on Saturday?").reply, /Saturday.*9:00 AM to 2:00 PM/);
  assert.match(agent.handle("Sunday hours?").reply, /Closed/);
});

test("answers prices and services from the database", () => {
  const { agent } = fresh();
  assert.match(agent.handle("How much is a consultation?").reply, /45 pounds/);
  assert.match(agent.handle("How much is teeth whitening?").reply, /299 pounds/);
  assert.match(agent.handle("What services do you offer?").reply, /Hygiene Clean/);
  assert.match(agent.handle("Who is on the team?").reply, /Dr Amara Reed/);
});

test("answers FAQ and policy questions, falls back without inventing", () => {
  const { agent } = fresh();
  assert.match(agent.handle("Can I cancel my appointment?").reply, /24 hours/);
  assert.match(agent.handle("Is there parking?").reply, /car park/);
  const fb = agent.handle("What is the weather in Paris?");
  assert.equal(fb.intent, "fallback");
  assert.match(fb.reply, /only answer from the studio information/);
});

test("full booking flow writes only after confirmation", () => {
  const { state, agent } = fresh();
  const before = state.appointments.length;
  assert.match(agent.handle("I would like to book a consultation tomorrow at 3pm").reply, /full name/);
  const confirm = agent.handle("My name is Alex Morgan, phone (415) 555-0199, email alex.morgan@example.com");
  assert.match(confirm.reply, /Please confirm/);
  assert.equal(state.appointments.length, before, "nothing booked before confirmation");
  const done = agent.handle("yes");
  assert.equal(done.intent, "booked");
  assert.equal(state.appointments.length, before + 1);
  const appt = state.appointments[state.appointments.length - 1];
  assert.equal(appt.date, "2026-12-31");
  assert.equal(appt.time, "15:00");
  assert.equal(appt.contactName, "Alex Morgan");
  assert.equal(isSlotFree(state, "2026-12-31", "15:00"), false, "slot now taken");
  const contact = state.contacts.find((c) => c.email === "alex.morgan@example.com");
  assert.ok(contact, "contact created");
  assert.equal(contact.status, "Patient");
});

test("declining confirmation books nothing", () => {
  const { state, agent } = fresh();
  const before = state.appointments.length;
  agent.handle("Book a hygiene clean tomorrow at 9am. My name is Sam Lee, phone (415) 555-0111");
  assert.match(agent.handle("no").reply, /nothing has been booked/);
  assert.equal(state.appointments.length, before);
});

test("seeded taken slot is refused with alternatives", () => {
  const { state, agent } = fresh();
  // Seeded: Owen Doyle, tomorrow 14:00.
  const r = agent.handle("Book a consultation tomorrow at 2pm");
  assert.match(r.reply, /already booked/);
  assert.match(r.reply, /Free slots/);
  assert.equal(state.appointments.filter((a) => a.date === "2026-12-31" && a.time === "14:00" && a.status === "booked").length, 1);
});

test("double booking the same slot fails at the database layer", () => {
  const { state } = fresh();
  const service = state.services[0];
  const { contact } = upsertContact(state, { name: "Test Person", phone: "(415) 555-0101", email: "test@example.com" });
  const first = bookAppointment(state, { contact, service, date: "2027-01-04", time: "09:00" });
  assert.equal(first.ok, true);
  const second = bookAppointment(state, { contact, service, date: "2027-01-04", time: "09:00" });
  assert.equal(second.ok, false);
  assert.match(second.error, /already booked/);
});

test("closed day and past date are refused", () => {
  const { state } = fresh();
  const service = state.services[0];
  const sunday = addDays(todayStr(NOW), 4); // 2027-01-03 is a Sunday
  assert.equal(slotsForDate(state, sunday).length, 0);
  assert.equal(bookAppointment(state, { contact: null, service, date: sunday, time: "10:00" }).ok, false);
  assert.equal(bookAppointment(state, { contact: null, service, date: "2026-12-01", time: "10:00" }).ok, false);
  // Saturday afternoon is closed
  const saturday = addDays(todayStr(NOW), 3);
  assert.equal(bookAppointment(state, { contact: null, service, date: saturday, time: "15:00" }).ok, false);
});

test("upsert updates an existing contact instead of duplicating", () => {
  const { state } = fresh();
  const before = state.contacts.length;
  const { contact, created } = upsertContact(state, { name: "James Kirk", phone: "(415) 555-0137", email: "james.kirk@example.com", notes: "Updated" });
  assert.equal(created, false);
  assert.equal(state.contacts.length, before);
  assert.equal(contact.notes, "Updated");
});

test("contact search matches name, phone, and status", () => {
  const { state } = fresh();
  assert.equal(searchContacts(state, "maya").length, 1);
  assert.equal(searchContacts(state, "555-0137").length, 1);
  assert.ok(searchContacts(state, "new lead").length >= 2);
  assert.equal(searchContacts(state, "nobody").length, 0);
});

test("metrics and analytics derive from the database", () => {
  const { state } = fresh();
  const m = metrics(state, NOW);
  assert.equal(m.contacts, 4);
  assert.ok(m.upcoming >= 3);
  assert.ok(m.conversion > 0 && m.conversion < 100);
  const a = analytics(state, NOW);
  assert.equal(a.days.length, 7);
  assert.ok(a.days.reduce((s, d) => s + d.calls, 0) === state.callLog.length);
});

test("slot selection starts a booking that still needs confirmation", () => {
  const { state, agent } = fresh();
  const before = state.appointments.length;
  assert.match(agent.setSlot("2026-12-31", "16:00"), /full name/);
  agent.handle("My name is Jo Bloggs, email jo.bloggs@example.com");
  assert.equal(state.appointments.length, before);
  assert.equal(agent.handle("confirm").intent, "booked");
  assert.equal(state.appointments.length, before + 1);
});

test("mid-booking price question is answered, booking resumes", () => {
  const { agent } = fresh();
  agent.handle("I want to book a consultation");
  assert.match(agent.handle("How much does it cost?").reply, /45 pounds|Consultation/);
  assert.match(agent.handle("tomorrow at 3pm, my name is Alex Morgan, phone (415) 555-0199").reply, /Please confirm/);
});
