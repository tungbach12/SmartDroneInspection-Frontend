import { useState, type ReactNode } from 'react';
import { Box, Chip, Paper, Stack, Tab, Tabs, Typography } from '@mui/material';
import FlightTakeoffRounded from '@mui/icons-material/FlightTakeoffRounded';
import PictureAsPdfRounded from '@mui/icons-material/PictureAsPdfRounded';
import type {
  EvidenceItem,
  FieldSession,
  Finding,
  InspectionReport,
  ReinspectionVerificationItem,
} from '@/features/inspections/api/inspectionApi';
import { ReportAuthoringPanel } from './ReportAuthoringPanel';
import { FlightOperationsReportView } from './FlightOperationsReportView';
import { resolvePreferredFlightSessionId } from '../utils/flightSessionSelection';
import { useLocale } from '@/shared/i18n/LocaleProvider';

export interface ReportDeliverableTabsProps {
  inspectionId: string;
  versions?: InspectionReport[] | undefined;
  openVersion: InspectionReport;
  onSelectVersion?: ((versionId: string) => void) | undefined;
  findings: Finding[];
  evidenceList: EvidenceItem[];
  fieldSessions?: FieldSession[] | undefined;
  reinspectionVerifications?: ReinspectionVerificationItem[] | undefined;
  inspectionItems?: string[] | null | undefined;
  canEdit?: boolean;
  assetName?: string | null | undefined;
  droneSummary?: string | null | undefined;
  flightPermitFileName?: string | null | undefined;
  headerBadge?: ReactNode | undefined;
}

export function ReportDeliverableTabs({
  inspectionId,
  versions,
  openVersion,
  onSelectVersion,
  findings,
  evidenceList,
  fieldSessions,
  reinspectionVerifications,
  inspectionItems,
  canEdit = false,
  assetName,
  droneSummary,
  flightPermitFileName,
  headerBadge,
}: ReportDeliverableTabsProps) {
  const { t } = useLocale();
  const [activeDocTab, setActiveDocTab] = useState<'inspection' | 'flight'>('inspection');

  return (
    <Stack spacing={3}>
      {versions && versions.length > 1 && onSelectVersion && (
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: '16px',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 600 }}>
              {t('Versions:')}
            </Typography>
            {versions.map((version) => {
              const isSelected = openVersion.id === version.id;
              return (
                <Chip
                  key={version.id}
                  label={`v${version.versionNo} · ${version.status}`}
                  variant={isSelected ? 'filled' : 'outlined'}
                  color={isSelected ? 'primary' : 'default'}
                  onClick={() => onSelectVersion(version.id)}
                  sx={{
                    cursor: 'pointer',
                    fontWeight: 600,
                    borderRadius: '8px',
                  }}
                />
              );
            })}
          </Stack>
        </Paper>
      )}

      <Paper
        variant="outlined"
        sx={{
          borderRadius: '12px',
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Box
          sx={{
            px: { xs: 2, sm: 2.5 },
            pt: 0.75,
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Tabs
            value={activeDocTab}
            onChange={(_, val: 'inspection' | 'flight') => setActiveDocTab(val)}
          >
            <Tab
              value="inspection"
              icon={<PictureAsPdfRounded fontSize="small" />}
              iconPosition="start"
              label={t('Findings report')}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            />
            <Tab
              value="flight"
              icon={<FlightTakeoffRounded fontSize="small" />}
              iconPosition="start"
              label={t('Flight operations')}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            />
          </Tabs>
        </Box>

        <Box sx={{ p: { xs: 2, sm: 2.5 } }}>
          {activeDocTab === 'inspection' ? (
            <ReportAuthoringPanel
              embedded
              version={openVersion}
              findings={findings}
              evidenceList={evidenceList}
              fieldSessions={fieldSessions}
              reinspectionVerifications={reinspectionVerifications}
              inspectionId={inspectionId}
              inspectionItems={inspectionItems}
              canEdit={canEdit}
              droneSummary={droneSummary}
              flightPermitFileName={flightPermitFileName}
              headerBadge={headerBadge}
            />
          ) : (
            (() => {
              const deliverableSessions =
                fieldSessions && fieldSessions.length > 0
                  ? fieldSessions
                  : openVersion.reportContext?.fieldSessions;
              const liveFlights = fieldSessions?.flatMap((s) => s.flights ?? []) ?? [];
              const deliverableFlights =
                liveFlights.length > 0 ? liveFlights : openVersion.reportContext?.flights;
              return (
                <FlightOperationsReportView
                  inspectionId={inspectionId}
                  fieldSessionId={resolvePreferredFlightSessionId(
                    deliverableSessions,
                    deliverableFlights,
                  )}
                  flights={deliverableFlights}
                  sessions={deliverableSessions}
                  version={openVersion}
                  evidenceList={evidenceList}
                  assetName={openVersion.reportContext?.assetName ?? assetName}
                  droneSummary={droneSummary}
                  flightPermitFileName={flightPermitFileName}
                />
              );
            })()
          )}
        </Box>
      </Paper>
    </Stack>
  );
}
