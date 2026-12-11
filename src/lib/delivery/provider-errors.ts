export class ProviderOperationPendingError extends Error {
  readonly code = "PROVIDER_DOCUMENTATION_REQUIRED";

  constructor(operation: string) {
    super(`${operation} is unavailable until the provider API documentation is verified.`);
    this.name = "ProviderOperationPendingError";
  }
}
