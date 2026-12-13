import { useRef, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import MoreVertOutlinedIcon from '@mui/icons-material/MoreVertOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { ServiceRequest } from '../../api/contractApi';
import { useUploadSignedContract } from '../../hooks/useContracts';
import { extractContractErrorText } from '../../shared/contractStage';
import { ContractDepositCard } from '../../shared/ContractDepositCard';
import { ContractFileBanner } from '../../shared/ContractFileBanner';
import { LegalBasisDialog } from '../../shared/LegalBasisDialog';
import { ReceiptPreviewDialog } from '../../shared/ReceiptPreviewDialog';
import { ManagerContractDraft } from './ManagerContractDraft';

function formatScanFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getScanKind(file: File): 'PDF' | 'PNG' | 'JPEG' | null {
  const lower = file.name.toLowerCase();
  if (file.type === 'application/pdf' || lower.endsWith('.pdf')) return 'PDF';
  if (file.type === 'image/png' || lower.endsWith('.png')) return 'PNG';
  if (file.type === 'image/jpeg' || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'JPEG';
  return null;
}

interface SelectedScanFileCardProps {
  file: File;
  disabled: boolean;
  onPreview: () => void;
  onClear: () => void;
}

function SelectedScanFileCard({ file, disabled, onPreview, onClear }: SelectedScanFileCardProps) {
  const { t } = useLocale();
  const kind = getScanKind(file);
  const FileIcon =
    kind === 'PDF'
      ? PictureAsPdfOutlinedIcon
      : kind === 'PNG' || kind === 'JPEG'
        ? ImageOutlinedIcon
        : InsertDriveFileOutlinedIcon;

  return (
    <Stack
      direction="row"
      spacing={1.25}
      sx={{
        alignItems: 'center',
        px: 1.25,
        py: 0.875,
        borderRadius: '8px',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.default',
        minWidth: 0,
      }}
    >
      <Box
        sx={{
          width: 32,
          height: 32,
          borderRadius: '6px',
          bgcolor: 'action.hover',
          color: 'primary.main',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <FileIcon fontSize="small" />
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" noWrap title={file.name} sx={{ fontWeight: 600 }}>
          {file.name}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          {formatScanFileSize(file.size)}
          {kind ? ` · ${kind}` : ''}
        </Typography>
      </Box>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          startIcon={<VisibilityOutlinedIcon fontSize="small" />}
          disabled={disabled}
          onClick={onPreview}
          sx={{
            borderRadius: '8px',
            fontWeight: 600,
            textTransform: 'none',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            color: 'text.primary',
          }}
        >
          {t('View')}
        </Button>
        <IconButton
          size="small"
          aria-label={t('Remove selected file')}
          disabled={disabled}
          onClick={onClear}
          sx={{ color: 'text.secondary' }}
        >
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </Stack>
    </Stack>
  );
}

interface ManagerContractUploadStepProps {
  request: ServiceRequest;
  onChanged: () => void;
  onError: (message: string) => void;
}

export function ManagerContractUploadStep({
  request,
  onChanged,
  onError,
}: ManagerContractUploadStepProps) {
  const { locale, t } = useLocale();
  const vi = locale === 'vi';
  const upload = useUploadSignedContract(request.id);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [scanMenuAnchor, setScanMenuAnchor] = useState<HTMLElement | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const hasSignedScan = Boolean(request.contractFileName);
  const hasDispatchedOccurrence = (request.occurrences ?? []).some(
    (occ) => Boolean(occ.inspectionId) || occ.status === 'ASSIGNED',
  );
  const canReplaceContract = request.status === 'CONTRACT_SIGNED' && !hasDispatchedOccurrence;

  const clearSelectedFile = () => {
    setFile(null);
    setPreviewOpen(false);
  };

  const submit = async () => {
    if (!file) {
      onError(t('Choose the signed contract scan (PDF, JPEG, or PNG).'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onError(t('The signed contract scan must be 10 MB or smaller.'));
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      onError(t('Choose a PDF, JPEG, or PNG signed contract scan.'));
      return;
    }
    try {
      await upload.mutateAsync(file);
      clearSelectedFile();
      setReplacing(false);
      onChanged();
    } catch (error) {
      onError(extractContractErrorText(error, 'Unable to upload contract.'));
    }
  };

  return (
    <Stack spacing={2.5}>
      <Box
        sx={{
          borderRadius: '10px',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          overflow: 'hidden',
        }}
      >
        <Stack
          direction="row"
          sx={{
            px: { xs: 2, sm: 2.5 },
            py: 1.75,
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1,
          }}
        >
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {t('Paper contract')}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<InfoOutlinedIcon fontSize="small" />}
            onClick={() => setLegalOpen(true)}
            sx={{
              textTransform: 'none',
              fontSize: '0.75rem',
              fontWeight: 600,
              borderRadius: '8px',
              borderColor: 'divider',
              color: 'text.secondary',
            }}
          >
            {t('Legal basis & terms')}
          </Button>
        </Stack>

        <Divider />

        {hasSignedScan ? (
            <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2 }}>
              <Stack spacing={1.5}>
                <ContractFileBanner
                  embedded
                  request={request}
                  onError={onError}
                  actions={
                    canReplaceContract ? (
                      <>
                        <Tooltip title={t('More signed scan actions')}>
                          <IconButton
                            size="small"
                            aria-label={t('More signed scan actions')}
                            onClick={(e) => setScanMenuAnchor(e.currentTarget)}
                            sx={{
                              border: '1px solid',
                              borderColor: 'divider',
                              borderRadius: '8px',
                              color: 'text.secondary',
                            }}
                          >
                            <MoreVertOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Menu
                          anchorEl={scanMenuAnchor}
                          open={Boolean(scanMenuAnchor)}
                          onClose={() => setScanMenuAnchor(null)}
                        >
                          <MenuItem
                            onClick={() => {
                              setScanMenuAnchor(null);
                              setReplacing((prev) => !prev);
                              clearSelectedFile();
                            }}
                          >
                            <ListItemIcon>
                              <CloudUploadOutlinedIcon fontSize="small" />
                            </ListItemIcon>
                            <ListItemText>
                              {replacing ? t('Cancel replace') : t('Replace signed scan')}
                            </ListItemText>
                          </MenuItem>
                        </Menu>
                      </>
                    ) : null
                  }
                />

                {canReplaceContract && replacing && (
                  <Stack
                    spacing={1.25}
                    sx={{
                      pt: 1.5,
                      borderTop: '1px dashed',
                      borderColor: 'divider',
                    }}
                  >
                    <input
                      ref={replaceInputRef}
                      hidden
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) => {
                        const picked = e.target.files?.[0] ?? null;
                        e.target.value = '';
                        if (picked) setFile(picked);
                      }}
                    />
                    <Typography variant="caption" color="text.secondary">
                      {t('Replace the signed contract scan before any occurrence is dispatched.')}
                    </Typography>
                    {file && (
                      <SelectedScanFileCard
                        file={file}
                        disabled={upload.isPending}
                        onPreview={() => setPreviewOpen(true)}
                        onClear={clearSelectedFile}
                      />
                    )}
                    <Stack
                      direction="row"
                      useFlexGap
                      spacing={1}
                      sx={{ flexWrap: 'wrap', alignItems: 'center' }}
                    >
                      {!file ? (
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<CloudUploadOutlinedIcon fontSize="small" />}
                          onClick={() => replaceInputRef.current?.click()}
                          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                        >
                          {t('Choose replacement scan')}
                        </Button>
                      ) : (
                        <Button
                          size="small"
                          variant="outlined"
                          color="inherit"
                          disabled={upload.isPending}
                          onClick={() => replaceInputRef.current?.click()}
                          sx={{
                            borderRadius: '8px',
                            fontWeight: 600,
                            textTransform: 'none',
                            borderColor: 'divider',
                            color: 'text.secondary',
                          }}
                        >
                          {t('Change file')}
                        </Button>
                      )}
                      <LoadingButton
                        size="small"
                        variant="contained"
                        color="primary"
                        disableElevation
                        loading={upload.isPending}
                        disabled={!file}
                        onClick={() => void submit()}
                        sx={{ borderRadius: '8px', fontWeight: 600, textTransform: 'none' }}
                      >
                        {t('Upload replacement scan')}
                      </LoadingButton>
                      <Button
                        size="small"
                        variant="text"
                        color="inherit"
                        disabled={upload.isPending}
                        onClick={() => {
                          setReplacing(false);
                          clearSelectedFile();
                        }}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, color: 'text.secondary' }}
                      >
                        {t('Cancel')}
                      </Button>
                    </Stack>
                  </Stack>
                )}
              </Stack>
            </Box>
        ) : (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr auto 1fr' },
            }}
          >
            <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2.25 }}>
              <ManagerContractDraft
                embedded
                key={request.id}
                requestId={request.id}
                locked={hasDispatchedOccurrence}
              />
            </Box>

            <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', md: 'block' } }} />
            <Divider sx={{ display: { xs: 'block', md: 'none' } }} />

            <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2.25 }}>
              <Stack spacing={1.25} sx={{ height: '100%', justifyContent: 'space-between' }}>
                <Box>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {t('Signed contract scan')}
                    </Typography>
                    <Chip
                      size="small"
                      variant="outlined"
                      label={vi ? 'Bắt buộc' : 'Required'}
                      sx={{ height: 22, fontSize: '0.75rem', fontWeight: 600, borderRadius: '6px' }}
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                    {t('Upload the scan after both parties sign offline.')} ({t('PDF, JPEG, or PNG · max 10 MB')})
                  </Typography>
                </Box>

                <input
                  ref={scanInputRef}
                  hidden
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    if (picked) setFile(picked);
                  }}
                />

                {!file ? (
                  <Box sx={{ pt: 0.25 }}>
                    <Button
                      size="small"
                      variant="contained"
                      color="primary"
                      disableElevation
                      startIcon={<CloudUploadOutlinedIcon fontSize="small" />}
                      onClick={() => scanInputRef.current?.click()}
                      sx={{ borderRadius: '8px', fontWeight: 600, textTransform: 'none' }}
                    >
                      {t('Upload signed scan')}
                    </Button>
                  </Box>
                ) : (
                  <Stack spacing={1.25} sx={{ pt: 0.25 }}>
                    <SelectedScanFileCard
                      file={file}
                      disabled={upload.isPending}
                      onPreview={() => setPreviewOpen(true)}
                      onClear={clearSelectedFile}
                    />
                    <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
                      <LoadingButton
                        size="small"
                        variant="contained"
                        color="primary"
                        disableElevation
                        loading={upload.isPending}
                        onClick={() => void submit()}
                        sx={{ borderRadius: '8px', fontWeight: 600, textTransform: 'none' }}
                      >
                        {t('Confirm upload')}
                      </LoadingButton>
                      <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        disabled={upload.isPending}
                        onClick={() => scanInputRef.current?.click()}
                        sx={{
                          borderRadius: '8px',
                          fontWeight: 600,
                          textTransform: 'none',
                          borderColor: 'divider',
                          color: 'text.secondary',
                        }}
                      >
                        {t('Change file')}
                      </Button>
                    </Stack>
                  </Stack>
                )}
              </Stack>
            </Box>
          </Box>
        )}
      </Box>

      {hasSignedScan && (
        <ContractDepositCard
          request={request}
          role="MANAGER"
          onChanged={onChanged}
          onError={onError}
        />
      )}

      <LegalBasisDialog open={legalOpen} onClose={() => setLegalOpen(false)} />
      <ReceiptPreviewDialog
        open={previewOpen && Boolean(file)}
        title={t('Signed contract scan')}
        fileName={file?.name ?? ''}
        fetchBlob={() => (file ? Promise.resolve(file) : Promise.reject(new Error('No file selected')))}
        loadingText={t('Loading preview…')}
        errorText="Unable to load file preview."
        onClose={() => setPreviewOpen(false)}
      />
    </Stack>
  );
}
