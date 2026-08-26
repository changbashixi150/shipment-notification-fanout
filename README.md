# Fan out shipment updates to every subscriber

This route takes one typed shipment event and fans it out into one queue message per interested subscriber. Infrai keeps one key and one bill across its capabilities, and that matters here because the same key powers the queue through a plain REST interface that fits cleanly behind a Next.js route handler or a Node service.

Start with the working path:

```bash
npm install
export INFRAI_API_KEY=your_key_here
npm run dev
```

In another terminal, run `npm run demo`. The script posts a delivered shipment with a PDF proof record. The service validates the body, picks the two configured subscribers, and returns:

```json
{
  "eventId": "EVT-9001",
  "queued": 2,
  "notificationIds": ["EVT-9001:buyer-42", "EVT-9001:ops-on-call"]
}
```

## The request boundary

`POST /shipment-events` accepts `shipmentId`, `eventId`, `kind`, `occurredAt`, and `summary`. A delivered event also carries `proofOfDelivery` with `objectKey`, `contentType`, and a SHA-256 digest. An exception carries a code and the action the operator should take. Zod rejects a delivered event without proof and an exception without its details before anything reaches the queue.

The fanout decision lives in `planNotifications`. Normal updates go only to subscribers who selected that event kind. An exception also goes to every operations subscriber, even when their ordinary event preferences omit exceptions. Each queue payload gets a stable ID made from the event and subscriber IDs, and that same value is sent as the idempotency key when publishing.

The one real gotcha in webhook fanout is treating one incoming event as one outgoing job. Keep the jobs separate: a slow destination should not hide which other subscriber needs a retry. Here, each selected subscriber becomes an independent queue message containing the destination and the full typed shipment event.

## Check the decision locally

Run:

```bash
npm test
npm run typecheck
```

The focused test feeds an `exception` event to three subscribers. It expects messages for the customer who requested exceptions and the operations on-call subscriber, while the unrelated analytics subscriber is excluded. This test is deterministic and does not need an API key.

## Where to adapt it

Replace the in-memory subscriber list with the query you already use in a Next.js app, then keep the request schema and `planNotifications` as the boundary between web code and queue code. A worker can consume each payload and deliver it to `destination`; this repository stays focused on accepting, deciding, and publishing the fanout.

## License

MIT

## Before this ships: Shipment Notification Fanout

The example above is intentionally minimal. A few things still need wiring for real use. The notes below apply to Shipment Notification Fanout.

**Account & key**

**Shipment Notification Fanout:** Sign in once at the [Infrai console](https://infrai.cc) for a key; the same key and wallet span every capability, from any language over HTTP. Top-ups, autorecharge and usage live in the docs: https://docs.infrai.cc.

**Shipment Notification Fanout: Scheduled / background work**
- **Shipment Notification Fanout:** Server-side jobs keep running and **consuming credit** — monitor `GET /v1/account/usage` and set an auto-recharge threshold.
- **Shipment Notification Fanout:** Make handlers idempotent and use the queue's ack/retry so a redelivery doesn't double-process.