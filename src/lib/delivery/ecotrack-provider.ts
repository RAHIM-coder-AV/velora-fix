import type {
  DeliveryConnectionTestResult,
  DeliveryFeeQuote,
  DeliveryFeeRequest,
  DeliveryLocation,
  DeliveryProviderAdapter,
  DeliveryProviderCapabilities,
  NormalizedShipmentStatus,
  ShipmentRequest,
  ShipmentResult,
} from "./types";
import { ECOTRACK_PROVIDER_CODE } from "./constants";

export { ECOTRACK_PROVIDER_CODE } from "./constants";

export interface EcotrackCourierConfiguration {
  courierCode: string;
  displayName: string;
  baseUrl: string;
  credentials: Record<string, string>;
}

export class ProviderOperationPendingError extends Error {
  readonly code = "PROVIDER_DOCUMENTATION_REQUIRED";

  constructor(operation: string) {
    super(
      `${operation} is pending verification of the official Ecotrack courier API documentation.`,
    );
    this.name = "ProviderOperationPendingError";
  }
}

const PENDING_CAPABILITIES: DeliveryProviderCapabilities = {
  cancelShipment: false,
  trackShipment: false,
  listWilayas: false,
  listCommunes: false,
  listStopdesks: false,
  quoteFees: false,
  webhooks: false,
};

export class EcotrackProvider implements DeliveryProviderAdapter {
  readonly code = ECOTRACK_PROVIDER_CODE;
  readonly capabilities = PENDING_CAPABILITIES;

  constructor(readonly configuration: EcotrackCourierConfiguration) {}

  async testConnection(): Promise<DeliveryConnectionTestResult> {
    throw new ProviderOperationPendingError("Connection testing");
  }

  async createShipment(
    request: ShipmentRequest,
    idempotencyKey: string,
  ): Promise<ShipmentResult> {
    void request;
    void idempotencyKey;
    throw new ProviderOperationPendingError("Shipment creation");
  }

  async cancelShipment(providerShipmentId: string): Promise<void> {
    void providerShipmentId;
    throw new ProviderOperationPendingError("Shipment cancellation");
  }

  async trackShipment(
    providerShipmentId: string,
  ): Promise<NormalizedShipmentStatus> {
    void providerShipmentId;
    throw new ProviderOperationPendingError("Shipment tracking");
  }

  async getWilayas(): Promise<DeliveryLocation[]> {
    throw new ProviderOperationPendingError("Wilaya lookup");
  }

  async getCommunes(wilayaCode: string): Promise<DeliveryLocation[]> {
    void wilayaCode;
    throw new ProviderOperationPendingError("Commune lookup");
  }

  async getStopdesks(
    wilayaCode: string,
    communeCode?: string,
  ): Promise<DeliveryLocation[]> {
    void wilayaCode;
    void communeCode;
    throw new ProviderOperationPendingError("Stopdesk lookup");
  }

  async quoteFee(request: DeliveryFeeRequest): Promise<DeliveryFeeQuote> {
    void request;
    throw new ProviderOperationPendingError("Delivery fee quote");
  }
}

export function createDeliveryProvider(
  providerCode: string,
  configuration: EcotrackCourierConfiguration,
): DeliveryProviderAdapter {
  if (providerCode === ECOTRACK_PROVIDER_CODE) {
    return new EcotrackProvider(configuration);
  }
  throw new Error(`Unsupported delivery provider: ${providerCode}`);
}
