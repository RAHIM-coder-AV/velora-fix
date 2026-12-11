import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EcotrackProvider,
  ProviderOperationPendingError,
} from "./ecotrack-provider";
import type { ShipmentRequest } from "./types";

const shipmentRequest: ShipmentRequest = {
  orderId: "order-id",
  reference: "order-reference",
  recipientName: "Recipient",
  phone: "0555000000",
  wilaya: "16",
  commune: "Alger Centre",
  address: "Address",
  deliveryType: "home",
  codAmount: 100,
  items: [],
};

test("Ecotrack operations remain explicitly pending until official docs are verified", async () => {
  const provider = new EcotrackProvider({
    courierCode: "some-courier",
    displayName: "Some Courier",
    baseUrl: "https://courier.example.org",
    credentials: {},
  });

  assert.ok(Object.values(provider.capabilities).every((capability) => !capability));
  for (const operation of [
    () => provider.testConnection(),
    () => provider.createShipment(shipmentRequest, "idempotency-key"),
    () => provider.cancelShipment("provider-id"),
    () => provider.trackShipment("provider-id"),
    () => provider.getWilayas(),
    () => provider.getCommunes("16"),
    () => provider.getStopdesks("16"),
    () =>
      provider.quoteFee({
        deliveryType: "home",
        wilayaCode: "16",
      }),
  ]) {
    await assert.rejects(operation, ProviderOperationPendingError);
  }
});
