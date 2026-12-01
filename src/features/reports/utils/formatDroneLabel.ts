/**
 * Formats an aircraft label for display without duplicating a brand prefix when
 * the model name already begins with the manufacturer's leading brand token
 * (e.g. manufacturer "Autel Robotics" + model "Autel EVO Max 4T").
 */
export function formatDroneLabel(
  manufacturer?: string | null,
  model?: string | null,
  serialNumber?: string | null,
): string {
  const cleanManufacturer = manufacturer?.trim() ?? '';
  const cleanModel = model?.trim() ?? '';
  const cleanSerial = serialNumber?.trim() ?? '';
  const brandFirstToken = cleanManufacturer.split(/\s+/)[0]?.toLowerCase() ?? '';
  const modelIncludesBrand =
    Boolean(cleanManufacturer && cleanModel) &&
    (cleanModel.toLowerCase().startsWith(cleanManufacturer.toLowerCase()) ||
      (brandFirstToken.length >= 3 && cleanModel.toLowerCase().startsWith(brandFirstToken)));
  const displayModel =
    cleanManufacturer && cleanModel
      ? modelIncludesBrand
        ? cleanModel
        : `${cleanManufacturer} ${cleanModel}`
      : cleanModel || cleanManufacturer;

  return [displayModel, cleanSerial].filter(Boolean).join(' · ');
}
