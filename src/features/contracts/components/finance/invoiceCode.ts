export function invoiceCode(inspectionId: string) {
  return `INV-${inspectionId.slice(0, 8).toUpperCase()}`;
}

export function isInvoiceCode(value: string) {
  return /^INV-[0-9A-F]{8}$/i.test(value.trim());
}
