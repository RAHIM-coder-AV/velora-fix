import type {
  DeliveryProviderCapabilities,
  DeliveryProviderDefinition,
} from "./types";
import { ECOTRACK_PROVIDER_CODE } from "./constants";

const PENDING_CAPABILITIES: DeliveryProviderCapabilities = {
  authenticate: false,
  validateConnection: false,
  createShipment: false,
  cancelShipment: false,
  generateLabel: false,
  trackShipment: false,
  getShipmentStatus: false,
  listServices: false,
  listWilayas: false,
  listCommunes: false,
  listStopdesks: false,
  quoteFees: false,
  webhooks: false,
};

const definitions: readonly DeliveryProviderDefinition[] = [
  {
    code: ECOTRACK_PROVIDER_CODE,
    platform: "ecotrack",
    displayName: "Ecotrack-powered courier",
    documentationStatus: "pending",
    operationsAvailable: false,
    capabilities: PENDING_CAPABILITIES,
  },
  {
    code: "hhd",
    platform: "other",
    displayName: "HHD",
    documentationStatus: "pending",
    operationsAvailable: false,
    capabilities: PENDING_CAPABILITIES,
  },
  {
    code: "samex",
    platform: "other",
    displayName: "SAMEX",
    documentationStatus: "pending",
    operationsAvailable: false,
    capabilities: PENDING_CAPABILITIES,
  },
  {
    code: "dhd",
    platform: "other",
    displayName: "DHD",
    documentationStatus: "pending",
    operationsAvailable: false,
    capabilities: PENDING_CAPABILITIES,
  },
  {
    code: "custom",
    platform: "other",
    displayName: "Other / custom carrier",
    documentationStatus: "pending",
    operationsAvailable: false,
    capabilities: PENDING_CAPABILITIES,
  },
];

export function listDeliveryProviderDefinitions(): DeliveryProviderDefinition[] {
  return definitions.map((definition) => ({
    ...definition,
    capabilities: { ...definition.capabilities },
  }));
}

export function getDeliveryProviderDefinition(
  code: string,
): DeliveryProviderDefinition | undefined {
  return definitions.find((definition) => definition.code === code);
}
