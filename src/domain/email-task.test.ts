import { describe, expect, it } from "vitest";
import { datesIn, deadlineFor, dkimVerified, emailTask, senderAllowed } from "./email-task";

const email = {
  from: "billing@example.edu",
  fromName: "Example College Billing",
  subject: "Fwd: Secure your registration",
  text: "Hello,\nPay or set up a payment plan by December 17 to keep your classes.\nQuestions? Call 555-1234.",
  receivedOn: "2026-11-24",
};

describe("which senders count", () => {
  const allowed = ["example.edu", "benefits@vets.example.gov"];
  it("takes a listed domain and its subdomains", () => {
    expect(senderAllowed("billing@example.edu", allowed)).toBe(true);
    expect(senderAllowed("noreply@mail.example.edu", allowed)).toBe(true);
  });
  it("takes a listed address only exactly", () => {
    expect(senderAllowed("Benefits@vets.example.gov", allowed)).toBe(true);
    expect(senderAllowed("other@vets.example.gov", allowed)).toBe(false);
  });
  it("doesn't take look-alike domains", () => {
    expect(senderAllowed("x@example.edu.evil.com", allowed)).toBe(false);
    expect(senderAllowed("x@notexample.edu", allowed)).toBe(false);
  });
});

describe("DKIM check", () => {
  it("passes when the sender's organization signed it", () => {
    expect(dkimVerified("mx.google.com; dkim=pass header.i=@mail.example.edu header.s=s1; spf=pass", "billing@example.edu")).toBe(true);
    expect(dkimVerified("mx.google.com; dkim=pass header.d=example.edu", "billing@example.edu")).toBe(true);
  });
  it("fails when the signature is someone else's or didn't pass", () => {
    expect(dkimVerified("mx.google.com; dkim=pass header.i=@evil.com; spf=pass", "billing@example.edu")).toBe(false);
    expect(dkimVerified("mx.google.com; dkim=fail header.i=@example.edu", "billing@example.edu")).toBe(false);
    expect(dkimVerified("", "billing@example.edu")).toBe(false);
  });
});

describe("dates in an email", () => {
  it("reads the usual ways a date is written", () => {
    expect(datesIn("by Dec. 17, 2026", "2026-11-24")).toEqual(["2026-12-17"]);
    expect(datesIn("by December 17th", "2026-11-24")).toEqual(["2026-12-17"]);
    expect(datesIn("due 12/17/2026 or 1/5/27", "2026-11-24")).toEqual(["2026-12-17", "2027-01-05"]);
    expect(datesIn("starts 2027-01-11", "2026-11-24")).toEqual(["2027-01-11"]);
  });
  it("puts a date with no year on its next occurrence after the email arrived", () => {
    expect(datesIn("classes start January 11", "2026-11-24")).toEqual(["2027-01-11"]);
  });
  it("ignores things that only look like dates", () => {
    expect(datesIn("Call 555-1234, room 13/40, Feb 30", "2026-11-24")).toEqual([]);
  });
});

describe("the Task's Deadline", () => {
  it("is the earliest date from today on", () => {
    const text = "Drop for non-payment January 5. Pay by December 17. Last term ended May 10, 2026.";
    expect(deadlineFor({ ...email, text }, "2026-11-24")).toBe("2026-12-17");
  });
  it("is a week after it arrived when the email has no date", () => {
    expect(deadlineFor({ ...email, subject: "Hi", text: "Please log in to check your account." }, "2026-11-24")).toBe("2026-12-01");
  });
  it("skips dates far in the future", () => {
    expect(deadlineFor({ ...email, subject: "x", text: "Valid through 12/31/2030." }, "2026-11-24")).toBe("2026-12-01");
  });
});

describe("one email, one Task", () => {
  it("is titled by the subject without Fwd:, due by its date, and marked From email", () => {
    expect(emailTask(email, "email-abc", "2026-11-24")).toEqual({
      id: "email-abc",
      title: "Secure your registration",
      due: "2026-12-17",
      done: false,
      note: "From Example College Billing · arrived 2026-11-24",
      from: "email",
    });
  });
  it("still has a title when the subject is empty", () => {
    expect(emailTask({ ...email, subject: "RE: " }, "e", "2026-11-24").title).toBe("Email with no subject");
  });
});
