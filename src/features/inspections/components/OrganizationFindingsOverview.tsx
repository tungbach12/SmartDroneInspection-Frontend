import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { useInspectionEvidence } from '../hooks/useInspections';
import { EvidenceGpsMapDialog } from './EvidenceGpsMapDialog';
import type { EvidenceItem, Finding, FindingSeverity } from '../api/inspectionApi';

export interface OrganizationFindingsOverviewProps {
  findings: Finding[];
  inspectionId: string;
}

export function OrganizationFindingsOverview({
  findings,
  inspectionId,
}: OrganizationFindingsOverviewProps) {
  const { t } = useLocale();

  const evidence = useInspectionEvidence(inspectionId);
  const [mapEvidence, setMapEvidence] = useState<EvidenceItem | null>(null);
  const officialFindings = findings.filter((finding) => finding.status === 'CONFIRMED');
  const pendingFindings = findings.filter((finding) => finding.status === 'PENDING');
  const severityOrder: FindingSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
  const severitySummary = severityOrder
    .map((severity) => ({
      severity,
      count: officialFindings.filter((finding) => finding.severity === severity).length,
    }))
    .filter((item) => item.count > 0);

  return (
    <Stack spacing={2}>
      <Alert severity="info" sx={{ borderRadius: '8px' }}>
        This is the Inspector’s findings overview, not a reviewer decision screen. A finding the
        Inspector has not confirmed is not official; the submitted report is reviewed as a whole on
        the Review report tab.
      </Alert>
      <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
        <Chip
          label={`${officialFindings.length} Inspector-confirmed finding(s)`}
          color="primary"
          variant="outlined"
          sx={{ borderRadius: '6px' }}
        />
        <Chip
          label={`${pendingFindings.length} awaiting Inspector review`}
          color={pendingFindings.length ? 'warning' : 'default'}
          variant="outlined"
          sx={{ borderRadius: '6px' }}
        />
        {severitySummary.map(({ severity, count }) => (
          <Chip key={severity} label={`${severity}: ${count}`} size="small" sx={{ borderRadius: '6px' }} />
        ))}
      </Stack>
      <Paper
        variant="outlined"
        sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '10px', boxShadow: 'none' }}
      >
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 0.5 }}>
          {t('Inspector findings')}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Only findings the Inspector confirmed are presented as official report findings. The rest
          are shown separately and cannot be accepted or edited here.
        </Typography>
        {officialFindings.length === 0 ? (
          <Alert severity="info" sx={{ borderRadius: '8px' }}>
            {t('The Inspector has not confirmed any report findings for this inspection.')}
          </Alert>
        ) : (
          <Stack spacing={1.5}>
            {officialFindings.map((finding) => {
              const linkedEvidence = (evidence.data ?? []).find((item) => item.id === finding.evidenceId);
              const hasGps =
                linkedEvidence?.latitude != null &&
                linkedEvidence?.longitude != null &&
                Number.isFinite(Number(linkedEvidence.latitude)) &&
                Number.isFinite(Number(linkedEvidence.longitude));
              return (
                <Box key={finding.id} sx={{ pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                  <Stack spacing={1}>
                    <Stack
                      direction="row"
                      useFlexGap
                      spacing={1}
                      sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                    >
                      <Typography sx={{ fontWeight: 700 }}>{finding.defectLabel}</Typography>
                      <Chip size="small" label={finding.severity} sx={{ borderRadius: '6px' }} />
                      <Chip
                        size="small"
                        color="success"
                        label={t('Inspector-confirmed')}
                        sx={{ borderRadius: '6px' }}
                      />
                      {hasGps && linkedEvidence && (
                        <Button
                          size="small"
                          variant="text"
                          color="primary"
                          startIcon={<PlaceOutlined sx={{ fontSize: 14 }} />}
                          onClick={() => setMapEvidence(linkedEvidence)}
                          sx={{
                            fontWeight: 600,
                            fontSize: '0.75rem',
                            textTransform: 'none',
                            minHeight: 26,
                            borderRadius: '6px',
                          }}
                        >
                          {t('View on map')}
                        </Button>
                      )}
                    </Stack>
                    {linkedEvidence?.locationDescription && (
                      <Typography variant="body2" color="text.secondary">
                        {linkedEvidence.locationDescription}
                      </Typography>
                    )}
                    {finding.technicalNotes?.trim() && (
                      <Typography variant="body2" color="text.secondary">
                        <strong>{t('Note')}:</strong> {finding.technicalNotes.trim()}
                      </Typography>
                    )}
                    {finding.evidenceId && (
                      <Typography variant="caption" color="text.secondary">
                        {t('Linked evidence ·')} {finding.evidenceId.slice(0, 8)}…
                      </Typography>
                    )}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        )}
      </Paper>
      {pendingFindings.length > 0 && (
        <Paper
          variant="outlined"
          sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '10px', boxShadow: 'none' }}
        >
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 0.5 }}>
            {t('Awaiting Inspector review')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {t('These are not official findings. The assigned Inspector confirms or removes them.')}
          </Typography>
          <Stack spacing={1}>
            {pendingFindings.map((finding) => {
              const linkedEvidence = (evidence.data ?? []).find((item) => item.id === finding.evidenceId);
              const hasGps =
                linkedEvidence?.latitude != null &&
                linkedEvidence?.longitude != null &&
                Number.isFinite(Number(linkedEvidence.latitude)) &&
                Number.isFinite(Number(linkedEvidence.longitude));
              return (
                <Box key={finding.id} sx={{ pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                  <Stack
                    direction="row"
                    useFlexGap
                    spacing={1}
                    sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                  >
                    <Typography sx={{ fontWeight: 600 }}>{finding.defectLabel}</Typography>
                    {finding.confidence !== null && (
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                        {`${Math.round(finding.confidence * 100)}% confidence`}
                      </Typography>
                    )}
                    <Chip
                      size="small"
                      color="warning"
                      label={t('Pending Inspector review')}
                      sx={{ borderRadius: '6px' }}
                    />
                    {hasGps && linkedEvidence && (
                      <Button
                        size="small"
                        variant="text"
                        color="primary"
                        startIcon={<PlaceOutlined sx={{ fontSize: 14 }} />}
                        onClick={() => setMapEvidence(linkedEvidence)}
                        sx={{
                          fontWeight: 600,
                          fontSize: '0.75rem',
                          textTransform: 'none',
                          minHeight: 26,
                          borderRadius: '6px',
                        }}
                      >
                        {t('View on map')}
                      </Button>
                    )}
                    {finding.modelName && (
                      <Typography variant="caption" color="text.secondary">
                        {finding.modelName}
                      </Typography>
                    )}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        </Paper>
      )}
      {mapEvidence && mapEvidence.latitude != null && mapEvidence.longitude != null && (
        <EvidenceGpsMapDialog
          open
          onClose={() => setMapEvidence(null)}
          fileName={mapEvidence.fileName}
          latitude={Number(mapEvidence.latitude)}
          longitude={Number(mapEvidence.longitude)}
          captureTime={mapEvidence.captureTime}
          locationDescription={mapEvidence.locationDescription}
        />
      )}
    </Stack>
  );
}
