// Three realistic client messages. They cover the three situations judges will ask about.
export const EXAMPLES = [
  {
    id: "complete",
    label: "Complete request",
    hint: "Clear scope, budget and deadline",
    text:
      "We need a simple website for our bakery, Sweet Crumbs. It should have a home page, a menu page with prices, and a contact page with a Google Map. " +
      "Customers should be able to place pickup orders online and pay by credit card using Stripe. The site must work well on mobile phones. " +
      "We want to launch before December 15, and our budget is 2000 dollars. Please use WordPress.",
  },
  {
    id: "incomplete",
    label: "Incomplete request",
    hint: "Short message, lots of gaps",
    text: "I want an app for my gym where members can book classes. It should also send reminders.",
  },
  {
    id: "vague",
    label: "Vague request",
    hint: "Full of subjective words",
    text:
      "Hi, we run a small bakery called Sweet Crumbs and need a modern, user-friendly website ASAP. It should have a home page, a menu page and a contact page. " +
      "Customers should be able to order online and pay somehow, maybe by card. We want it to look professional and load fast. " +
      "Please use WordPress if possible. Let us know the cost.",
  },
];
