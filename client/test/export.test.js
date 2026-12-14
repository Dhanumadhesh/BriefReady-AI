import test from "node:test";
import assert from "node:assert/strict";
import { briefToMarkdown, checklistToMarkdown, questionsToMessage, TBC } from "../src/lib/export.js";

test("briefToMarkdown includes all structured sections and defaults missing fields to TBC", () => {
  const md = briefToMarkdown(
    {
      overview: "Online bakery ordering portal",
      objective: "Allow local customers to place pickup orders",
      scope: "",
      target_users: "",
      features: ["Menu page", "Pickup checkout"],
      functional_requirements: ["Customers can browse menu items"],
      non_functional_requirements: [],
      deliverables: ["Deployed web app"],
      constraints: ["Must use Stripe"],
      timeline: "",
      assumptions: ["Client provides product photos"],
      items_requiring_confirmation: ["Launch date"],
    },
    "Bakery Portal"
  );

  assert.match(md, /# Bakery Portal/);
  assert.match(md, /## Overview\nOnline bakery ordering portal/);
  assert.match(md, new RegExp(`## Scope\\n${TBC}`));
  assert.match(md, new RegExp(`## Target users\\n${TBC}`));
  assert.match(md, /## Functional requirements\n- Customers can browse menu items/);
  assert.match(md, new RegExp(`## Non-functional requirements\\n${TBC}`));
  assert.match(md, /## Assumptions\n- Client provides product photos/);
  assert.match(md, /## Items requiring confirmation\n- Launch date/);
});

test("checklistToMarkdown formats done and pending deliverables", () => {
  const md = checklistToMarkdown([
    { id: "1", text: "Menu page", done: true },
    { id: "2", text: "Stripe checkout", done: false },
  ]);
  assert.equal(md, "- [x] Menu page\n- [ ] Stripe checkout");
});

test("questionsToMessage sorts selected questions High to Low in a client-ready message", () => {
  const msg = questionsToMessage([
    { priority: "Low", question: "Do you have brand colors?" },
    { priority: "High", question: "What is your target launch date?" },
    { priority: "Medium", question: "Which payment methods are needed?" },
  ]);
  const highIdx = msg.indexOf("What is your target launch date?");
  const medIdx = msg.indexOf("Which payment methods are needed?");
  const lowIdx = msg.indexOf("Do you have brand colors?");
  assert.ok(highIdx < medIdx && medIdx < lowIdx);
});
