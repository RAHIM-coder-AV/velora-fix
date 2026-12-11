import type {
  DeliveryProviderAdapter,
  DeliveryProviderCapabilities,
  DeliveryConnectionTestResult,
  DeliveryFeeQuote,
  DeliveryFeeRequest,
  DeliveryLocation,
  DeliveryService,
  NormalizedShipmentStatus,
  ShipmentRequest,
  ShipmentResult,
  ShipmentTrackingResult,
  ShippingLabel,
} from "./types";
import {
  EcotrackProvider,
  type EcotrackCourierConfiguration,
} from "./ecotrack-provider";
import { getDeliveryProviderDefinition } from "./provider-registry";
import { ECOTRACK_PROVIDER_CODE } from "./constants";
import { ProviderOperationPendingError } from "./provider-errors";

export type DeliveryAdapterConfiguration = EcotrackCourierConfiguration;
export type DeliveryAdapterFactory = (
  configuration: DeliveryAdapterConfiguration,
) => DeliveryProviderAdapter;

const adapterFactories = new Map<string, DeliveryAdapterFactory>([
  [ECOTRACK_PROVIDER_CODE, (configuration) => new EcotrackProvider(configuration)],
]);

export function registerDeliveryProviderAdapter(
  code: string,
  factory: DeliveryAdapterFactory,
): void {
  if (!getDeliveryProviderDefinition(code)) {
    throw new Error(`Cannot register an unknown delivery provider: ${code}`);
  }
  adapterFactories.set(code, factory);
}

export function createDeliveryProvider(
  providerCode: string,
  configuration: DeliveryAdapterConfiguration,
): DeliveryProviderAdapter {
  if (!getDeliveryProviderDefinition(providerCode)) {
    throw new Error(`Unsupported delivery provider: ${providerCode}`);
  }
  return (
    adapterFactories.get(providerCode)?.(configuration) ??
    new PendingDeliveryProvider(providerCode)
  );
}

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

class PendingDeliveryProvider implements DeliveryProviderAdapter {
  readonly capabilities = PENDING_CAPABILITIES;

  constructor(readonly code: string) {}

  async authenticate(): Promise<void> {
    throw new ProviderOperationPendingError("Authentication");
  }

  async validateConnection(): Promise<DeliveryConnectionTestResult> {
    throw new ProviderOperationPendingError("Connection validation");
  }
  async createShipment(request: ShipmentRequest, idempotencyKey: string): Promise<ShipmentResult> {
    void request;
    void idempotencyKey;
    throw new ProviderOperationPendingError("Shipment creation");
  }
  async cancelShipment(providerShipmentId: string): Promise<void> {
    void providerShipmentId;
    throw new ProviderOperationPendingError("Shipment cancellation");
  }
  async generateLabel(providerShipmentId: string): Promise<ShippingLabel> {
    void providerShipmentId;
    throw new ProviderOperationPendingError("Label generation");
  }
  async trackShipment(providerShipmentId: string): Promise<ShipmentTrackingResult> {
    void providerShipmentId;
    throw new ProviderOperationPendingError("Shipment tracking");
  }
  async getShipmentStatus(providerShipmentId: string): Promise<NormalizedShipmentStatus> {
    void providerShipmentId;
    throw new ProviderOperationPendingError("Shipment status");
  }
  async getAvailableServices(): Promise<DeliveryService[]> {
    throw new ProviderOperationPendingError("Service listing");
  }
  async getWilayas(): Promise<DeliveryLocation[]> {
    throw new ProviderOperationPendingError("Wilaya lookup");
  }
  async getCommunes(wilayaCode: string): Promise<DeliveryLocation[]> {
    void wilayaCode;
    throw new ProviderOperationPendingError("Commune lookup");
  }
  async getStopdesks(wilayaCode: string, communeCode?: string): Promise<DeliveryLocation[]> {
    void wilayaCode;
    void communeCode;
    throw new ProviderOperationPendingError("Stopdesk lookup");
  }
  async quoteFee(request: DeliveryFeeRequest): Promise<DeliveryFeeQuote> {
    void request;
    throw new ProviderOperationPendingError("Fee quote");
  }
}
