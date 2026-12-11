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
  cancelShipment: boolean;
  trackShipment: boolean;
  listWilayas: boolean;
  listCommunes: boolean;
  listStopdesks: boolean;
  quoteFees: boolean;
  webhooks: boolean;
}

export interface DeliveryConnectionTestResult {
  connected: boolean;
  accountLabel?: string;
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
}

export interface DeliveryProviderAdapter {
  readonly code: string;
  readonly capabilities: DeliveryProviderCapabilities;
  testConnection(): Promise<DeliveryConnectionTestResult>;
  createShipment(request: ShipmentRequest, idempotencyKey: string): Promise<ShipmentResult>;
  cancelShipment(providerShipmentId: string): Promise<void>;
  trackShipment(providerShipmentId: string): Promise<NormalizedShipmentStatus>;
  getWilayas(): Promise<DeliveryLocation[]>;
  getCommunes(wilayaCode: string): Promise<DeliveryLocation[]>;
  getStopdesks(wilayaCode: string, communeCode?: string): Promise<DeliveryLocation[]>;
  quoteFee(request: DeliveryFeeRequest): Promise<DeliveryFeeQuote>;
}
