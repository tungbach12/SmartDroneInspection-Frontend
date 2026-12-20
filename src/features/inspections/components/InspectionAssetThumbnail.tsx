import { Box } from '@mui/material';
import ApartmentRounded from '@mui/icons-material/ApartmentRounded';
import { AuthenticatedImage } from '@/shared/ui/AuthenticatedImage';
import { inspectionApi } from '../api/inspectionApi';

interface InspectionAssetThumbnailProps {
  inspectionId: string;
  assetPhotoDocumentId?: string | null | undefined;
  alt: string;
  size?: number;
}

export function InspectionAssetThumbnail({
  inspectionId,
  assetPhotoDocumentId,
  alt,
  size = 38,
}: InspectionAssetThumbnailProps) {
  const fallback = (
    <Box
      aria-hidden="true"
      sx={{
        width: '100%',
        height: '100%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'rgba(55, 88, 249, 0.08)',
        color: 'primary.main',
      }}
    >
      <ApartmentRounded sx={{ fontSize: Math.max(14, Math.round(size * 0.48)) }} />
    </Box>
  );

  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: size <= 24 ? '6px' : size <= 36 ? '8px' : '10px',
        overflow: 'hidden',
        flexShrink: 0,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.default',
      }}
    >
      {assetPhotoDocumentId ? (
        <AuthenticatedImage
          src={inspectionApi.assetPhotoContentUrl(inspectionId, assetPhotoDocumentId, 'thumb')}
          alt={alt}
          maxHeight={size}
          fallback={fallback}
          sx={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 0 }}
        />
      ) : (
        fallback
      )}
    </Box>
  );
}
