import type {
  DeliveryConnectionTestResult,
  DeliveryService,
  DeliveryFeeQuote,
  DeliveryFeeRequest,
  DeliveryLocation,
  DeliveryProviderAdapter,
  DeliveryProviderCapabilities,
  NormalizedShipmentStatus,
  ShipmentRequest,
  ShipmentResult,
  ShipmentTrackingResult,
  ShippingLabel,
} from "./types";
import { ECOTRACK_PROVIDER_CODE } from "./constants";
import { ProviderOperationPendingError } from "./provider-errors";

export { ECOTRACK_PROVIDER_CODE } from "./constants";
export { ProviderOperationPendingError } from "./provider-errors";

export interface EcotrackCourierConfiguration {
  courierCode: string;
  displayName: string;
  baseUrl: string;
  credentials: Record<string, string>;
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

export class EcotrackProvider implements DeliveryProviderAdapter {
  readonly code = ECOTRACK_PROVIDER_CODE;
  readonly capabilities = PENDING_CAPABILITIES;

  constructor(readonly configuration: EcotrackCourierConfiguration) {}

  async authenticate(): Promise<void> {
    throw new ProviderOperationPendingError("Authentication");
  }

  async validateConnection(): Promise<DeliveryConnectionTestResult> {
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

  async generateLabel(providerShipmentId: string): Promise<ShippingLabel> {
    void providerShipmentId;
    throw new ProviderOperationPendingError("Label generation");
  }

  async trackShipment(
    providerShipmentId: string,
  ): Promise<ShipmentTrackingResult> {
    void providerShipmentId;
    throw new ProviderOperationPendingError("Shipment tracking");
  }

  async getShipmentStatus(
    providerShipmentId: string,
  ): Promise<NormalizedShipmentStatus> {
    void providerShipmentId;
    throw new ProviderOperationPendingError("Shipment status");
  }

  async getAvailableServices(): Promise<DeliveryService[]> {
    throw new ProviderOperationPendingError("Service lookup");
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
