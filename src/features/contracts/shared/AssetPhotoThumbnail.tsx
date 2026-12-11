import { Fragment, useState } from 'react';
import { Box, Button, ButtonBase, Stack, Typography } from '@mui/material';
import ApartmentRounded from '@mui/icons-material/ApartmentRounded';
import { useAssetDocuments } from '@/features/assets/hooks/useAssetDocuments';
import { useAsset } from '@/features/assets/hooks/useAssets';
import { RestrictedAirspaceChip } from '@/shared/airspace/RestrictedAirspaceNotice';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { AuthenticatedImage } from '@/shared/ui/AuthenticatedImage';
import { formatLocationLabel } from '@/shared/ui/formatLocation';
import type { ServiceRequest, ServiceRequestAssetSummary } from '../api/contractApi';
import { resolveRequestAssets, resolveRequestDisplayTitle } from './contractStage';

interface AssetPhotoThumbnailProps {
  assetId: string;
  alt: string;
  size?: number;
}

/**
 * Renders the primary uploaded photo of a building asset with a calm architectural icon fallback.
 */
export function AssetPhotoThumbnail({
  assetId,
  alt,
  size = 56,
}: AssetPhotoThumbnailProps) {
  const documentsQuery = useAssetDocuments(assetId);
  const imageDocs = (documentsQuery?.data ?? []).filter((doc) =>
    doc.contentType?.toLowerCase().startsWith('image/'),
  );
  const primaryImage =
    imageDocs.find((doc) => doc.documentType === 'ASSET_PHOTO') ?? imageDocs[0] ?? null;

  const fallback = (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'rgba(55, 88, 249, 0.08)',
        color: 'primary.main',
      }}
    >
      <ApartmentRounded sx={{ fontSize: Math.max(12, Math.round(size * 0.48)) }} />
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
      {primaryImage ? (
        <AuthenticatedImage
          src={`/assets/${assetId}/documents/${primaryImage.id}/content`}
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

interface RequestBuildingCardsProps {
  assets: ServiceRequestAssetSummary[];
  onSelectAsset?: (asset: ServiceRequestAssetSummary) => void;
  checkpointCountByAssetId?: Map<string, number> | undefined;
}

/**
 * Single uniform card inside a multi-building request grid, checking each building's own airspace
 * status so zone warnings apply specifically to affected structures.
 */
function RequestBuildingCardItem({
  item,
  onSelectAsset,
  checkpointCount,
}: {
  item: ServiceRequestAssetSummary;
  onSelectAsset?: ((asset: ServiceRequestAssetSummary) => void) | undefined;
  checkpointCount?: number | undefined;
}) {
  const { t } = useLocale();
  const assetQuery = useAsset(item.assetId);
  const rawAsset = assetQuery?.data;
  const asset = rawAsset && rawAsset.id === item.assetId ? rawAsset : undefined;
  const displayName =
    item.assetName?.trim() || asset?.name?.trim() || item.assetCode?.trim() || asset?.code?.trim() || item.assetId;
  const code = item.assetCode?.trim() || asset?.code?.trim() || '';
  const rawLocation = item.assetLocationText ?? asset?.locationText ?? '';
  const shortLocation = rawLocation ? formatLocationLabel(rawLocation, '') : '';
  const subtitle = [code, shortLocation].filter(Boolean).join(' · ');
  const ariaLabel = code ? `${code} · ${displayName}` : displayName;

  const content = (
    <>
      <AssetPhotoThumbnail assetId={item.assetId} alt={displayName} size={44} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography
          variant="body2"
          title={displayName}
          sx={{
            fontWeight: 650,
            color: 'text.primary',
            fontSize: '0.84rem',
            lineHeight: 1.32,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {displayName}
        </Typography>
        {subtitle && (
          <Typography
            variant="caption"
            noWrap
            title={subtitle}
            sx={{
              display: 'block',
              color: 'text.secondary',
              fontSize: '0.74rem',
              lineHeight: 1.35,
              mt: 0.2,
            }}
          >
            {subtitle}
          </Typography>
        )}
        <Stack direction="row" spacing={0.75} sx={{ mt: 0.45, flexWrap: 'wrap', alignItems: 'center' }}>
          <RestrictedAirspaceChip
            latitude={asset?.latitude}
            longitude={asset?.longitude}
            compact
          />
          {checkpointCount != null && checkpointCount > 0 && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontWeight: 600, fontSize: '0.7rem', fontVariantNumeric: 'tabular-nums' }}
            >
              {checkpointCount} {checkpointCount === 1 ? t('checkpoint') : t('checkpoints')}
            </Typography>
          )}
        </Stack>
      </Box>
    </>
  );

  const cardSx = {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 1.25,
    p: 1.15,
    borderRadius: '10px',
    border: '1px solid',
    borderColor: 'divider',
    bgcolor: 'background.default',
    textAlign: 'left',
    minWidth: 0,
  };

  if (onSelectAsset) {
    return (
      <ButtonBase
        type="button"
        aria-label={ariaLabel}
        onClick={() => onSelectAsset(item)}
        sx={{
          ...cardSx,
          transition: 'border-color 140ms ease, background-color 140ms ease',
          '&:hover': {
            borderColor: 'primary.main',
            bgcolor: 'rgba(55, 88, 249, 0.04)',
          },
        }}
      >
        {content}
      </ButtonBase>
    );
  }

  return <Box sx={cardSx}>{content}</Box>;
}

const MAX_INITIAL_CARDS = 6;

/**
 * Renders a uniform responsive grid of building cards so every building appears equally with its
 * own thumbnail, full readable title, location, and individual airspace warning if applicable.
 * Collapses beyond 6 buildings so large multi-building requests stay compact by default.
 */
export function RequestBuildingCards({
  assets,
  onSelectAsset,
  checkpointCountByAssetId,
}: RequestBuildingCardsProps) {
  const { locale } = useLocale();
  const [expanded, setExpanded] = useState(false);
  const canCollapse = assets.length > MAX_INITIAL_CARDS;
  const visibleAssets = canCollapse && !expanded ? assets.slice(0, MAX_INITIAL_CARDS) : assets;

  return (
    <Stack spacing={1}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(260px, 1fr))' },
          gap: 1,
        }}
      >
        {visibleAssets.map((item) => (
          <RequestBuildingCardItem
            key={item.assetId}
            item={item}
            onSelectAsset={onSelectAsset}
            checkpointCount={checkpointCountByAssetId?.get(item.assetId)}
          />
        ))}
      </Box>
      {canCollapse && (
        <Box>
          <Button
            size="small"
            variant="text"
            onClick={() => setExpanded((prev) => !prev)}
            sx={{ textTransform: 'none', fontWeight: 650, px: 0.5, minHeight: 28 }}
          >
            {expanded
              ? locale === 'vi'
                ? 'Thu gọn danh sách'
                : 'Show fewer'
              : locale === 'vi'
                ? `Xem tất cả ${assets.length} công trình`
                : `Show all ${assets.length} buildings`}
          </Button>
        </Box>
      )}
    </Stack>
  );
}

const MAX_INLINE_LIST_BUILDINGS = 3;

/**
 * Plan A row cell summary for ServiceRequestListView:
 * - Left: 38x38 thumbnail for single building, or compact 26x26 horizontal photo cluster (+N)
 *   for multi-building requests
 * - Right: 2 uniform single-line rows (Title = Building or Building Count, Subtitle = Code · Area
 *   or Building Names), keeping every request row identical height without scope/description noise
 */
export function RequestRowSummary({ request }: { request: ServiceRequest }) {
  const { locale } = useLocale();
  const assets = resolveRequestAssets(request);
  const isSingle = assets.length <= 1;
  const single = assets[0];

  const singleAssetName = single?.assetName?.trim() || request.assetName?.trim() || '';
  const singleCode = single?.assetCode?.trim() || request.assetCode?.trim() || '';
  const rawLocation = single?.assetLocationText ?? request.assetLocationText ?? '';
  const shortLocation = rawLocation ? formatLocationLabel(rawLocation, '') : '';
  const singleTitle = singleAssetName || resolveRequestDisplayTitle(request, locale);
  const singleSubtitle =
    [singleCode, shortLocation].filter(Boolean).join(' · ') || `#${request.id.slice(0, 8)}`;

  const visible = assets.slice(0, MAX_INLINE_LIST_BUILDINGS);
  const remaining = assets.length - visible.length;
  const hiddenTooltip = assets
    .slice(MAX_INLINE_LIST_BUILDINGS)
    .map((item) => item.assetName?.trim() || item.assetCode?.trim() || item.assetId)
    .join(', ');
  const fullTooltip = isSingle
    ? [singleTitle, singleCode, shortLocation].filter(Boolean).join(' · ')
    : assets
        .map((item) => {
          const name = item.assetName?.trim() || item.assetCode?.trim() || item.assetId;
          return item.assetCode && item.assetName ? `${name} · ${item.assetCode}` : name;
        })
        .join(', ');

  return (
    <Stack
      direction="row"
      spacing={1.25}
      title={fullTooltip}
      sx={{ alignItems: 'center', minWidth: 0 }}
    >
      <Stack direction="row" spacing={0.45} sx={{ alignItems: 'center', flexShrink: 0 }}>
        {isSingle ? (
          <AssetPhotoThumbnail
            assetId={single?.assetId ?? request.assetId}
            alt={singleTitle}
            size={38}
          />
        ) : (
          <>
            {visible.map((item) => {
              const displayName = item.assetName?.trim() || item.assetCode?.trim() || item.assetId;
              return (
                <AssetPhotoThumbnail
                  key={item.assetId}
                  assetId={item.assetId}
                  alt={displayName}
                  size={26}
                />
              );
            })}
            {remaining > 0 && (
              <Box
                title={hiddenTooltip}
                sx={{
                  height: 26,
                  minWidth: 26,
                  px: 0.6,
                  borderRadius: '7px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  bgcolor: 'rgba(55, 88, 249, 0.1)',
                  color: 'primary.main',
                  fontSize: '0.72rem',
                  fontWeight: 750,
                  flexShrink: 0,
                }}
              >
                +{remaining}
              </Box>
            )}
          </>
        )}
      </Stack>

      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography
          variant="body2"
          noWrap
          sx={{
            fontWeight: 700,
            color: 'text.primary',
            fontSize: '0.86rem',
            lineHeight: 1.32,
          }}
        >
          {isSingle
            ? singleTitle
            : locale === 'vi'
              ? `${assets.length} công trình`
              : `${assets.length} buildings`}
        </Typography>
        <Typography
          variant="caption"
          noWrap
          sx={{
            display: 'block',
            color: 'text.secondary',
            fontSize: '0.76rem',
            lineHeight: 1.35,
            mt: 0.15,
          }}
        >
          {isSingle ? (
            singleSubtitle
          ) : (
            <>
              {visible.map((item, idx) => {
                const displayName =
                  item.assetName?.trim() || item.assetCode?.trim() || item.assetId;
                return (
                  <Fragment key={item.assetId}>
                    {idx > 0 ? ', ' : ''}
                    <Box component="span">{displayName}</Box>
                  </Fragment>
                );
              })}
              {remaining > 0
                ? locale === 'vi'
                  ? `, +${remaining} công trình khác`
                  : `, +${remaining} more`
                : ''}
            </>
          )}
        </Typography>
      </Box>
    </Stack>
  );
}
