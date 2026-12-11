import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EcotrackProvider,
  ProviderOperationPendingError,
} from "./ecotrack-provider";
import { createDeliveryProvider } from "./adapter-registry";
import { listDeliveryProviderDefinitions } from "./provider-registry";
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
    () => provider.authenticate(),
    () => provider.validateConnection(),
    () => provider.createShipment(shipmentRequest, "idempotency-key"),
    () => provider.cancelShipment("provider-id"),
    () => provider.trackShipment("provider-id"),
    () => provider.generateLabel("provider-id"),
    () => provider.getShipmentStatus("provider-id"),
    () => provider.getAvailableServices(),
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

test("registered providers without verified adapters never claim operational support", async () => {
  const definitions = listDeliveryProviderDefinitions();
  for (const code of ["ecotrack-generic", "hhd", "samex", "dhd", "custom"]) {
    const definition = definitions.find((item) => item.code === code);
    assert.ok(definition);
    assert.equal(definition.documentationStatus, "pending");
    assert.equal(definition.operationsAvailable, false);
  }

  for (const code of ["hhd", "samex", "dhd", "custom"]) {
    const adapter = createDeliveryProvider(code, {
      courierCode: code,
      displayName: code,
      baseUrl: "https://carrier.example.org",
      credentials: { token: "secret" },
    });
    assert.ok(Object.values(adapter.capabilities).every((capability) => !capability));
    await assert.rejects(() => adapter.createShipment(shipmentRequest, "key"), ProviderOperationPendingError);
  }
});
