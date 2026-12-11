export type DeliveryType = "home" | "stopdesk";

export type NormalizedShipmentStatus =
  | "pending"
  | "created"
  | "awaiting_pickup"
  | "picked_up"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "returned"
  | "cancelled"
  | "failed"
  | "unknown";

export interface DeliveryProviderCapabilities {
  authenticate: boolean;
  validateConnection: boolean;
  createShipment: boolean;
  cancelShipment: boolean;
  generateLabel: boolean;
  trackShipment: boolean;
  getShipmentStatus: boolean;
  listServices: boolean;
  listWilayas: boolean;
  listCommunes: boolean;
  listStopdesks: boolean;
  quoteFees: boolean;
  webhooks: boolean;
}

export interface DeliveryProviderDefinition {
  code: string;
  platform: "ecotrack" | "other";
  displayName: string;
  documentationStatus: "pending" | "verified";
  operationsAvailable: boolean;
  capabilities: DeliveryProviderCapabilities;
}

export interface DeliveryConnectionTestResult {
  connected: boolean;
  accountLabel?: string;
}

export interface DeliveryService {
  code: string;
  name: string;
  deliveryTypes: DeliveryType[];
}

export interface DeliveryLocation {
  code: string;
  name: string;
  parentCode?: string;
}

export interface DeliveryFeeRequest {
  deliveryType: DeliveryType;
  wilayaCode: string;
  communeCode?: string;
  weight?: number;
}

export interface DeliveryFeeQuote {
  amount: number;
  currency: string;
}

export interface ShipmentRequest {
  orderId: string;
  reference: string;
  recipientName: string;
  phone: string;
  secondaryPhone?: string;
  wilaya: string;
  commune: string;
  address: string;
  deliveryType: DeliveryType;
  codAmount: number;
  note?: string;
  items: Array<{ name: string; quantity: number; unitPrice: number }>;
}

export interface ShipmentResult {
  providerShipmentId?: string;
  trackingNumber: string;
  status: NormalizedShipmentStatus;
  label?: ShippingLabel;
}

export interface ShippingLabel {
  url: string;
  format: "pdf" | "png" | "zpl" | "other";
}

export interface ShipmentTrackingResult {
  status: NormalizedShipmentStatus;
  events: Array<{
    status: NormalizedShipmentStatus;
    occurredAt: string;
    detail?: string;
  }>;
}

export interface DeliveryProviderAdapter {
  readonly code: string;
  readonly capabilities: DeliveryProviderCapabilities;
  authenticate(): Promise<void>;
  validateConnection(): Promise<DeliveryConnectionTestResult>;
  createShipment(request: ShipmentRequest, idempotencyKey: string): Promise<ShipmentResult>;
  cancelShipment(providerShipmentId: string): Promise<void>;
  generateLabel(providerShipmentId: string): Promise<ShippingLabel>;
  trackShipment(providerShipmentId: string): Promise<ShipmentTrackingResult>;
  getShipmentStatus(providerShipmentId: string): Promise<NormalizedShipmentStatus>;
  getAvailableServices(): Promise<DeliveryService[]>;
  getWilayas(): Promise<DeliveryLocation[]>;
  getCommunes(wilayaCode: string): Promise<DeliveryLocation[]>;
  getStopdesks(wilayaCode: string, communeCode?: string): Promise<DeliveryLocation[]>;
  quoteFee(request: DeliveryFeeRequest): Promise<DeliveryFeeQuote>;
}
