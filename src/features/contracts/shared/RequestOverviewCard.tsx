import { type MouseEvent, type ReactNode, useState } from 'react';
import {
  Avatar,
  Box,
  ButtonBase,
  Chip,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { useAssetDocuments } from '@/features/assets/hooks/useAssetDocuments';
import { useAsset } from '@/features/assets/hooks/useAssets';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { AuthenticatedImage } from '@/shared/ui/AuthenticatedImage';
import { StatusChip } from '@/shared/ui/StatusChip';
import { RestrictedAirspaceChip } from '@/shared/airspace/RestrictedAirspaceNotice';
import type { ServiceRequest, ServiceRequestAssetSummary } from '../api/contractApi';
import { usePartnerInspectors } from '../hooks/useContracts';
import { AssetOverviewDialog } from './AssetOverviewDialog';
import { RequestBuildingCards } from './AssetPhotoThumbnail';
import { CheckpointsOverviewDialog } from './CheckpointsOverviewDialog';
import { CustomerOverviewDialog } from './CustomerOverviewDialog';
import { InspectorOverviewDialog } from './InspectorOverviewDialog';
import {
  type ContractRole,
  formatRequestScheduleSummary,
  getEffectiveRequestStatus,
  getStatusLabel,
  hasAcceptedScheduleWindow,
  resolveAssetDisplay,
  resolveMultiAssetCheckpoints,
  resolveRequestAssets,
  resolveRequestDisplayTitle,
  statusTone,
} from './contractStage';

interface RequestOverviewCardProps {
  request: ServiceRequest;
  role: ContractRole;
  effectiveStatus?: ServiceRequest['status'];
}

function OverviewField({
  label,
  value,
  tabular = false,
}: {
  label: string;
  value: ReactNode;
  tabular?: boolean;
}) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography
        variant="caption"
        sx={{
          display: 'block',
          color: 'text.secondary',
          fontSize: '0.75rem',
          fontWeight: 600,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          lineHeight: 1.2,
          mb: 0.25,
        }}
      >
        {label}
      </Typography>
      {typeof value === 'string' ? (
        <Typography
          variant="body2"
          noWrap
          title={value}
          sx={{
            color: 'text.primary',
            fontWeight: 600,
            fontSize: '0.84rem',
            lineHeight: 1.35,
            fontVariantNumeric: tabular ? 'tabular-nums' : undefined,
          }}
        >
          {value}
        </Typography>
      ) : (
        <Box
          sx={{
            color: 'text.primary',
            fontWeight: 600,
            fontSize: '0.84rem',
            lineHeight: 1.35,
            minWidth: 0,
            fontVariantNumeric: tabular ? 'tabular-nums' : undefined,
          }}
        >
          {value}
        </Box>
      )}
    </Box>
  );
}

function renderStakeholderValue(
  name: string,
  avatarUrl?: string | null,
  labelClassName?: string,
): ReactNode {
  const trimmed = name.trim();
  if (!trimmed || trimmed === '—') {
    return '—';
  }
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Avatar
        src={avatarUrl || undefined}
        alt={trimmed}
        sx={{ width: 22, height: 22, fontSize: '0.75rem', fontWeight: 700, flexShrink: 0 }}
      >
        {trimmed.slice(0, 1).toUpperCase()}
      </Avatar>
      <Typography
        variant="body2"
        component="span"
        className={labelClassName}
        noWrap
        title={trimmed}
        sx={{
          color: 'text.primary',
          fontWeight: 600,
          fontSize: '0.84rem',
          lineHeight: 1.35,
        }}
      >
        {trimmed}
      </Typography>
    </Stack>
  );
}

function renderClickableStakeholder(
  name: string,
  avatarUrl: string | null | undefined,
  ariaLabel: string,
  onClick: (event: MouseEvent<HTMLButtonElement>) => void,
): ReactNode {
  return (
    <ButtonBase
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title={ariaLabel}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'flex-start',
        maxWidth: '100%',
        textAlign: 'left',
        borderRadius: '6px',
        px: 0.5,
        mx: -0.5,
        transition: 'color 150ms ease, background-color 150ms ease',
        '&:hover': {
          bgcolor: 'action.hover',
        },
        '&:hover .stakeholder-name-label': {
          color: 'primary.main',
          textDecoration: 'underline',
        },
      }}
    >
      {renderStakeholderValue(name, avatarUrl, 'stakeholder-name-label')}
    </ButtonBase>
  );
}

/**
 * Unified request header and collapsible role-aware overview sitting above the 4-step lifecycle
 * body so status, type, and key asset/team context stay together in one compact card.
 */
export function RequestOverviewCard({
  request,
  role,
  effectiveStatus,
}: RequestOverviewCardProps) {
  const { locale, t, formatDate } = useLocale();
  const [selectedDialogAsset, setSelectedDialogAsset] = useState<ServiceRequestAssetSummary | null>(
    null,
  );
  const [checkpointsDialogOpen, setCheckpointsDialogOpen] = useState(false);
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  const [selectedInspector, setSelectedInspector] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [inspectorMenuAnchorEl, setInspectorMenuAnchorEl] = useState<HTMLElement | null>(null);
  const assetQuery = useAsset(request.assetId);
  const selectedDialogAssetQuery = useAsset(selectedDialogAsset?.assetId ?? request.assetId);
  const documentsQuery = useAssetDocuments(request.assetId);
  const assetDisplay = resolveAssetDisplay(request, assetQuery.data);
  const requestAssets = resolveRequestAssets(request);
  const isMultiAsset = requestAssets.length > 1;
  const signedInUserName = useAuthStore((state) => state.userName);
  const signedInUserAvatarUrl = useAuthStore((state) => state.user?.avatarUrl);

  const imageDocs = (documentsQuery?.data ?? []).filter((doc) =>
    doc.contentType?.toLowerCase().startsWith('image/'),
  );
  const primaryImageDoc =
    imageDocs.find((doc) => doc.documentType === 'ASSET_PHOTO') ?? imageDocs[0] ?? null;

  const resolvedStatus = effectiveStatus ?? getEffectiveRequestStatus(request);
  const scheduleLabel = formatRequestScheduleSummary(request, formatDate, locale, t);
  const compactLocation = assetDisplay.location
    ? assetDisplay.location.replace(/^Pinned Location\s*\(([^)]+)\)$/i, '$1')
    : '—';
  const activeOccurrences = (request.occurrences ?? []).filter((occ) => occ.status !== 'CANCELLED');

  const multiCheckpoints = isMultiAsset
    ? resolveMultiAssetCheckpoints(request, assetQuery.data)
    : null;
  const checkpointCountByAssetId =
    multiCheckpoints && multiCheckpoints.groups.length > 0
      ? new Map(multiCheckpoints.groups.map((group) => [group.assetId, group.items.length]))
      : undefined;
  const hasRequestCheckpoints = (request.inspectionItems ?? []).some((item) => Boolean(item.trim()));
  const checkpointCount = isMultiAsset
    ? (multiCheckpoints?.totalCount ?? 0)
    : assetDisplay.checkpointLabels.length;
  const hasGroupedAssets = Boolean(multiCheckpoints && multiCheckpoints.groups.length > 1);
  const checkpointsCountLabel = isMultiAsset
    ? checkpointCount > 0
      ? `${checkpointCount} ${checkpointCount === 1 ? t('item') : t('items')} · ${requestAssets.length} ${locale === 'vi' ? 'công trình' : 'buildings'}`
      : locale === 'vi'
        ? 'Theo từng công trình'
        : 'Per building'
    : checkpointCount === 1
      ? `1 ${t('item')}`
      : `${checkpointCount} ${t('items')}`;
  const checkpointsValue: ReactNode =
    isMultiAsset && checkpointCount === 0 && !hasRequestCheckpoints ? (
      <Typography
        component="span"
        variant="body2"
        sx={{ fontWeight: 500, fontSize: '0.84rem', color: 'text.secondary', lineHeight: 1.35 }}
      >
        {locale === 'vi' ? 'Theo từng công trình' : 'Per building'}
      </Typography>
    ) : !isMultiAsset && checkpointCount === 0 ? (
      '—'
    ) : (
      <ButtonBase
        type="button"
        onClick={() => setCheckpointsDialogOpen(true)}
        aria-label={`${t('View inspection items')}: ${checkpointsCountLabel}`}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          maxWidth: '100%',
          textAlign: 'left',
          borderRadius: '6px',
          px: 0.5,
          mx: -0.5,
          transition: 'color 150ms ease, background-color 150ms ease',
          '&:hover': {
            bgcolor: 'action.hover',
          },
          '&:hover .checkpoints-count-label': {
            color: 'primary.main',
            textDecoration: 'underline',
          },
        }}
      >
        <Typography
          component="span"
          className="checkpoints-count-label"
          noWrap
          sx={{
            fontWeight: 600,
            fontSize: '0.84rem',
            color: 'text.primary',
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.35,
          }}
        >
          {checkpointsCountLabel}
        </Typography>
      </ButtonBase>
    );

  const managerLabel =
    role === 'MANAGER'
      ? request.serviceManager?.fullName || signedInUserName || '—'
      : request.serviceManager?.fullName || t('Waiting for manager');
  const hasAssignedManager =
    role === 'MANAGER'
      ? Boolean(request.serviceManager?.fullName || signedInUserName)
      : Boolean(request.serviceManager?.fullName);
  const managerAvatarUrl =
    request.serviceManager?.avatarUrl ??
    (role === 'MANAGER' && !request.serviceManager?.fullName ? signedInUserAvatarUrl : undefined);
  const managerValue: ReactNode = hasAssignedManager ? (
    renderStakeholderValue(managerLabel, managerAvatarUrl)
  ) : (
    <Typography
      component="span"
      variant="body2"
      sx={{ fontWeight: 500, fontSize: '0.84rem', color: 'text.secondary', lineHeight: 1.35 }}
    >
      {managerLabel}
    </Typography>
  );

  const scheduledCount =
    request.requestType === 'RECURRING'
      ? request.occurrenceCount ?? request.occurrences.length
      : 0;

  const assignedInspectors: Array<{ id: string; name: string; occurrenceIndices: number[] }> = [];
  let hasPendingInspectorAcceptance = false;
  for (const occ of [...activeOccurrences].sort((a, b) => a.occurrenceIndex - b.occurrenceIndex)) {
    if (!occ.inspectorId) continue;
    if (occ.assignmentStatus !== 'ACCEPTED') {
      if (occ.assignmentStatus === 'PENDING_ACCEPTANCE') {
        hasPendingInspectorAcceptance = true;
      }
      continue;
    }
    const displayName = occ.inspectorName?.trim() || `#${occ.inspectorId.slice(0, 8)}`;
    const existing = assignedInspectors.find((item) => item.id === occ.inspectorId);
    if (existing) {
      existing.occurrenceIndices.push(occ.occurrenceIndex);
    } else {
      assignedInspectors.push({
        id: occ.inspectorId,
        name: displayName,
        occurrenceIndices: [occ.occurrenceIndex],
      });
    }
  }
  const primaryInspector = assignedInspectors[0];
  const { data: partnerInspectors } = usePartnerInspectors(role === 'MANAGER' && Boolean(primaryInspector));
  const primaryInspectorAvatarUrl = partnerInspectors?.find((inspector) => inspector.id === primaryInspector?.id)
    ?.avatarUrl;

  const customerDisplayName =
    request.ownerCustomerName?.trim() ||
    (request.ownerCustomerId ? `#${request.ownerCustomerId.slice(0, 8)}` : '');
  const customerValue: ReactNode = customerDisplayName
    ? renderClickableStakeholder(
        customerDisplayName,
        request.ownerCustomerAvatarUrl,
        `${t('View customer details')}: ${customerDisplayName}`,
        () => setCustomerDialogOpen(true),
      )
    : '—';

  const inspectorValue: ReactNode =
    !primaryInspector ? (
      <Typography
        component="span"
        variant="body2"
        sx={{ fontWeight: 500, fontSize: '0.84rem', color: 'text.secondary', lineHeight: 1.35 }}
      >
        {hasPendingInspectorAcceptance ? t('Pending acceptance') : t('Unassigned')}
      </Typography>
    ) : assignedInspectors.length === 1 ? (
      renderClickableStakeholder(
        primaryInspector.name,
        primaryInspectorAvatarUrl,
        `${t('View inspector profile')}: ${primaryInspector.name}`,
        () =>
          setSelectedInspector({
            id: primaryInspector.id,
            name: primaryInspector.name,
          }),
      )
    ) : (
      renderClickableStakeholder(
        `${primaryInspector.name} (+${assignedInspectors.length - 1})`,
        primaryInspectorAvatarUrl,
        t('View inspector profile'),
        (event) => setInspectorMenuAnchorEl(event.currentTarget),
      )
    );

  const scheduleFieldLabel = hasAcceptedScheduleWindow(request)
    ? t('Scheduled window')
    : t('Requested window');
  const summaryFields: Array<{ label: string; value: ReactNode; tabular?: boolean }> =
    role === 'MANAGER'
      ? [
          { label: t('Customer'), value: customerValue },
          { label: t('Inspector'), value: inspectorValue },
          { label: t('Inspection items'), value: checkpointsValue },
          { label: scheduleFieldLabel, value: scheduleLabel, tabular: true },
        ]
      : isMultiAsset
        ? [
            { label: t('Service manager'), value: managerValue },
            { label: t('Inspection items'), value: checkpointsValue },
            { label: scheduleFieldLabel, value: scheduleLabel, tabular: true },
          ]
        : [
            { label: t('Service manager'), value: managerValue },
            { label: t('Location'), value: compactLocation },
            { label: t('Inspection items'), value: checkpointsValue },
            { label: scheduleFieldLabel, value: scheduleLabel, tabular: true },
          ];

  return (
    <>
      <Paper
        elevation={0}
        sx={{
          px: { xs: 1.75, sm: 2.25 },
          py: { xs: 1.25, sm: 1.5 },
          borderRadius: '10px',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          boxShadow: 'none',
        }}
      >
        <Stack spacing={1.25}>
          <Stack
            direction="row"
            spacing={1.5}
            sx={{
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              rowGap: 0.75,
              gap: 1.5,
            }}
          >
            <Stack
              direction="row"
              spacing={1.25}
              sx={{
                alignItems: 'center',
                flexWrap: 'wrap',
                rowGap: 0.5,
                minWidth: 0,
                flex: 1,
              }}
            >
              {!isMultiAsset ? (
                <ButtonBase
                  type="button"
                  onClick={() =>
                    setSelectedDialogAsset({
                      assetId: request.assetId,
                      assetName: assetDisplay.name,
                      assetCode: assetDisplay.code,
                      assetLocationText: assetDisplay.location,
                    })
                  }
                  aria-label={`${t('View full asset details')}: ${assetDisplay.name}`}
                  title={t('View full asset details')}
                  sx={{
                    textAlign: 'left',
                    borderRadius: '8px',
                    px: 0.5,
                    mx: -0.5,
                    py: 0.25,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 1.25,
                    maxWidth: '100%',
                    transition: 'color 150ms ease, background-color 150ms ease',
                    '&:hover': {
                      color: 'primary.main',
                      bgcolor: 'action.hover',
                    },
                    '&:hover .asset-title-text': {
                      color: 'primary.main',
                      textDecoration: 'underline',
                    },
                  }}
                >
                  {primaryImageDoc && (
                    <Box
                      sx={{
                        width: 36,
                        height: 36,
                        flexShrink: 0,
                        borderRadius: '8px',
                        border: '1px solid',
                        borderColor: 'divider',
                        bgcolor: 'action.hover',
                        overflow: 'hidden',
                      }}
                    >
                      <AuthenticatedImage
                        src={`/assets/${request.assetId}/documents/${primaryImageDoc.id}/content`}
                        alt={assetDisplay.name}
                        maxHeight={36}
                        sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    </Box>
                  )}
                  <Typography
                    component="span"
                    variant="subtitle2"
                    className="asset-title-text"
                    sx={{
                      fontWeight: 700,
                      color: 'text.primary',
                      fontSize: '0.95rem',
                      lineHeight: 1.35,
                    }}
                  >
                    {assetDisplay.name}
                  </Typography>
                </ButtonBase>
              ) : (
                <Typography
                  variant="subtitle2"
                  sx={{
                    fontWeight: 700,
                    color: 'text.primary',
                    fontSize: '0.95rem',
                    lineHeight: 1.35,
                  }}
                >
                  {resolveRequestDisplayTitle(request, locale)}
                </Typography>
              )}
              <StatusChip
                status={resolvedStatus}
                label={getStatusLabel(resolvedStatus, t)}
                tone={statusTone(resolvedStatus)}
              />
              {!isMultiAsset && (
                <RestrictedAirspaceChip
                  latitude={assetQuery.data?.latitude}
                  longitude={assetQuery.data?.longitude}
                />
              )}
              <Chip
                size="small"
                variant="outlined"
                label={request.requestType === 'ONE_TIME' ? t('One-time') : t('Recurring')}
                sx={{ height: 22, fontSize: '0.75rem', fontWeight: 600 }}
              />
              {scheduledCount > 0 && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={`${scheduledCount} ${t('occurrences')}`}
                  sx={{ height: 22, fontSize: '0.75rem', fontWeight: 600 }}
                />
              )}
            </Stack>
          </Stack>

          {isMultiAsset && (
            <RequestBuildingCards
              assets={requestAssets}
              onSelectAsset={(item) => setSelectedDialogAsset(item)}
              checkpointCountByAssetId={checkpointCountByAssetId}
            />
          )}

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: 'repeat(2, minmax(0, 1fr))',
                sm: 'repeat(2, minmax(0, 1fr))',
                md: `repeat(${summaryFields.length}, minmax(0, 1fr))`,
              },
              gap: { xs: 1.25, md: 2 },
              pt: 1.15,
              borderTop: '1px solid',
              borderColor: 'divider',
            }}
          >
            {summaryFields.map((field) => (
              <OverviewField
                key={field.label}
                label={field.label}
                value={field.value}
                tabular={Boolean(field.tabular)}
              />
            ))}
          </Box>
        </Stack>
      </Paper>

      <AssetOverviewDialog
        open={Boolean(selectedDialogAsset)}
        onClose={() => setSelectedDialogAsset(null)}
        assetId={selectedDialogAsset?.assetId ?? request.assetId}
        asset={
          selectedDialogAsset?.assetId === request.assetId
            ? assetQuery.data
            : selectedDialogAssetQuery.data
        }
        fallbackName={selectedDialogAsset?.assetName ?? assetDisplay.name}
        fallbackCode={selectedDialogAsset?.assetCode ?? assetDisplay.code}
        fallbackLocation={selectedDialogAsset?.assetLocationText ?? assetDisplay.location}
      />
      <CheckpointsOverviewDialog
        open={checkpointsDialogOpen}
        onClose={() => setCheckpointsDialogOpen(false)}
        items={assetDisplay.checkpointLabels}
        source={assetDisplay.checkpointsSource}
        assetGroups={hasGroupedAssets ? multiCheckpoints?.groups : undefined}
        groupSource={hasGroupedAssets ? multiCheckpoints?.source : undefined}
      />
      <CustomerOverviewDialog
        open={customerDialogOpen}
        onClose={() => setCustomerDialogOpen(false)}
        request={request}
        assetName={assetDisplay.name}
      />
      <Menu
        anchorEl={inspectorMenuAnchorEl}
        open={Boolean(inspectorMenuAnchorEl)}
        onClose={() => setInspectorMenuAnchorEl(null)}
      >
        {assignedInspectors.map((inspector) => (
          <MenuItem
            key={inspector.id}
            onClick={() => {
              setInspectorMenuAnchorEl(null);
              setSelectedInspector({ id: inspector.id, name: inspector.name });
            }}
          >
            <ListItemText
              primary={inspector.name}
              secondary={inspector.occurrenceIndices.map((idx) => `#${idx}`).join(', ')}
            />
          </MenuItem>
        ))}
      </Menu>
      <InspectorOverviewDialog
        open={Boolean(selectedInspector)}
        onClose={() => setSelectedInspector(null)}
        inspectorId={selectedInspector?.id ?? null}
        fallbackName={selectedInspector?.name}
        assetName={assetDisplay.name}
      />
    </>
  );
}
