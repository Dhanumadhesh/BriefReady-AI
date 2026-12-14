import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addCriterion, countCriteria, createAcceptance, deleteCriterion, editCriterion, isValidAcceptance, restoreCriterion, setVerified,
} from "../src/lib/criteria.js";

const response = {
  items: [
    { index: 0, requirement: "Menu page", source_quote: "a menu page", status: "ok", reason: "", criteria: ["Menu is shown.", "Menu opens."] },
    { index: 1, requirement: "Contact page", source_quote: "a contact page", status: "insufficient", reason: "More detail.", criteria: [] },
  ],
  meta: { removedCriteria: 0 },
};

test("creates a traceable, unverified structure from the response", () => {
  const a = createAcceptance(response);
  assert.deepEqual(a.items.map((i) => i.id), ["confirmed-0", "confirmed-1"]);
  assert.equal(a.items[0].quote, "a menu page");
  assert.ok(a.items[0].criteria.every((c) => c.origin === "ai" && !c.verified));
  assert.equal(countCriteria(a), 2);
  assert.ok(isValidAcceptance(JSON.parse(JSON.stringify(a)))); // survives storage
});

test("add, edit, verify and delete change only the target requirement", () => {
  const start = createAcceptance(response);
  const snapshot = JSON.stringify(start);

  let a = addCriterion(start, "confirmed-1", "  Contact page opens.  ");
  assert.equal(a.items[1].criteria[0].text, "Contact page opens.");
  assert.equal(a.items[1].criteria[0].origin, "user");
  assert.equal(addCriterion(a, "confirmed-1", "   "), a);

  const id = a.items[0].criteria[0].id;
  a = setVerified(a, "confirmed-0", id, true);
  const verified = a.items[0].criteria[0];
  a = editCriterion(a, "confirmed-0", id, "Menu is shown with prices.");
  assert.equal(a.items[0].criteria[0].verified, false); // new wording needs re-checking
  assert.equal(a.items[0].criteria[0].edited, true);
  assert.deepEqual(restoreCriterion(a, "confirmed-0", verified).items[0].criteria[0], verified);

  a = deleteCriterion(a, "confirmed-0", id);
  assert.deepEqual(a.items[0].criteria.map((c) => c.text), ["Menu opens."]);
  assert.equal(a.items[1].criteria.length, 1);
  assert.equal(JSON.stringify(start), snapshot); // original not mutated
});

test("damaged data is rejected", () => {
  assert.throws(() => createAcceptance({}), /unexpected response/);
  for (const bad of [null, undefined, {}, { items: [null] }, { items: [{ id: "x", requirement: "y", criteria: [null] }] }]) {
    assert.equal(isValidAcceptance(bad), false);
  }
});
