import express from "express";
import { ZodError } from "zod";
import { InfraiError, infrai } from "./infrai_queue.js";
import { planNotifications, shipmentEventSchema, type Subscriber } from "./shipment_event.js";

const subscribers: Subscriber[] = [
  {
    subscriberId: "buyer-42",
    destination: "https://shop.example/webhooks/shipments",
    eventKinds: ["in_transit", "delivered", "exception"],
    role: "customer",
  },
  {
    subscriberId: "ops-on-call",
    destination: "https://ops.example/hooks/logistics",
    eventKinds: ["delivered"],
    role: "operations",
  },
];

export const app = express();
app.use(express.json());

app.post("/shipment-events", async (request, response) => {
  try {
    const event = shipmentEventSchema.parse(request.body);
    const notifications = planNotifications(event, subscribers);
    await Promise.all(
      notifications.map((notification) =>
        infrai.queue.publish(notification, notification.notificationId),
      ),
    );
    response.status(202).json({
      eventId: event.eventId,
      queued: notifications.length,
      notificationIds: notifications.map(({ notificationId }) => notificationId),
    });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ error: "invalid_shipment_event", issues: error.issues });
      return;
    }
    if (error instanceof InfraiError) {
      const status = error.status >= 400 && error.status < 500 ? error.status : 502;
      response.status(status).json({ error: error.code, message: error.message });
      return;
    }
    response.status(502).json({ error: "notification_publish_failed" });
  }
});

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => console.log(`Shipment webhook listening on http://localhost:${port}`));
}
