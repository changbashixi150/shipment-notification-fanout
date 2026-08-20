export {};

const response = await fetch("http://localhost:3000/shipment-events", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    shipmentId: "SHP-1042",
    eventId: "EVT-9001",
    kind: "delivered",
    occurredAt: "2026-08-14T09:30:00.000Z",
    summary: "Parcel signed for at the front desk",
    proofOfDelivery: {
      objectKey: "deliveries/SHP-1042/signature.pdf",
      contentType: "application/pdf",
      sha256: "a".repeat(64),
    },
  }),
});

console.log(response.status, await response.json());
