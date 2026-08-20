import { describe, expect, it } from "vitest";
import { planNotifications, shipmentEventSchema, type Subscriber } from "../src/shipment_event.js";

const subscribers: Subscriber[] = [
  {
    subscriberId: "customer",
    destination: "https://store.example/shipment-hook",
    eventKinds: ["exception"],
    role: "customer",
  },
  {
    subscriberId: "on-call",
    destination: "https://ops.example/on-call",
    eventKinds: ["delivered"],
    role: "operations",
  },
  {
    subscriberId: "analytics",
    destination: "https://data.example/events",
    eventKinds: ["in_transit"],
    role: "customer",
  },
];

describe("exception notification policy", () => {
  it("queues the subscriber and operations on-call, but not unrelated subscribers", () => {
    const event = shipmentEventSchema.parse({
      shipmentId: "SHP-7",
      eventId: "EVT-8",
      kind: "exception",
      occurredAt: "2026-08-14T09:30:00.000Z",
      summary: "Delivery address needs confirmation",
      exception: { code: "ADDRESS_CHECK", actionRequired: "Confirm the unit number" },
    });

    const notifications = planNotifications(event, subscribers);

    expect(notifications.map(({ subscriberId }) => subscriberId)).toEqual(["customer", "on-call"]);
    expect(notifications.map(({ notificationId }) => notificationId)).toEqual([
      "EVT-8:customer",
      "EVT-8:on-call",
    ]);
  });
});
