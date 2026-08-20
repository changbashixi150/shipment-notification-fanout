import { z } from "zod";

export const eventKinds = ["picked_up", "in_transit", "delivered", "exception"] as const;

const proofOfDeliverySchema = z.object({
  objectKey: z.string().min(1),
  contentType: z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export const shipmentEventSchema = z.object({
  shipmentId: z.string().min(1),
  eventId: z.string().min(1),
  kind: z.enum(eventKinds),
  occurredAt: z.string().datetime(),
  summary: z.string().min(1),
  proofOfDelivery: proofOfDeliverySchema.optional(),
  exception: z.object({
    code: z.string().min(1),
    actionRequired: z.string().min(1),
  }).optional(),
}).superRefine((event, context) => {
  if (event.kind === "delivered" && !event.proofOfDelivery) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["proofOfDelivery"],
      message: "delivered events require proof of delivery",
    });
  }
  if (event.kind === "exception" && !event.exception) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["exception"],
      message: "exception events require exception details",
    });
  }
});

export type ShipmentEvent = z.infer<typeof shipmentEventSchema>;
export type EventKind = (typeof eventKinds)[number];

export type Subscriber = {
  subscriberId: string;
  destination: string;
  eventKinds: EventKind[];
  role: "customer" | "operations";
};

export type Notification = {
  notificationId: string;
  subscriberId: string;
  destination: string;
  shipment: ShipmentEvent;
};

export function planNotifications(event: ShipmentEvent, subscribers: Subscriber[]): Notification[] {
  return subscribers
    .filter((subscriber) =>
      subscriber.eventKinds.includes(event.kind) ||
      (event.kind === "exception" && subscriber.role === "operations"),
    )
    .map((subscriber) => ({
      notificationId: `${event.eventId}:${subscriber.subscriberId}`,
      subscriberId: subscriber.subscriberId,
      destination: subscriber.destination,
      shipment: event,
    }));
}
