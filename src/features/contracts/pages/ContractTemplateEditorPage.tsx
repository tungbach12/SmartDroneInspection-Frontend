import { lazy, Suspense, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getSectionPath } from '@/app/permissions/accessPolicy';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { contractDocumentApi } from '../api/contractDocumentApi';
import { useContractWordEditor } from '../shared/useContractWordEditor';
import oneTimeStarter from '../templates/hop-dong-kiem-dinh-mot-lan.docx?url';
import recurringStarter from '../templates/hop-dong-kiem-dinh-dinh-ky.docx?url';

const Editor = lazy(() => import('@/shared/ui/DocxEmbeddedEditor'));
const starters = {
  ONE_TIME: {
    url: oneTimeStarter,
    fileName: 'hop-dong-kiem-dinh-mot-lan.docx',
    vi: 'Hợp đồng kiểm định một lần',
    en: 'One-time inspection contract',
  },
  RECURRING: {
    url: recurringStarter,
    fileName: 'hop-dong-kiem-dinh-dinh-ky.docx',
    vi: 'Hợp đồng kiểm định định kỳ',
    en: 'Recurring inspection contract',
  },
};

function TemplateEditorHeader({ title, fileName, backTo, saving, children }: {
  title: string;
  fileName?: string;
  backTo: string;
  saving?: boolean;
  children?: ReactNode;
}) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  return (
    <Stack component="header" direction="row" useFlexGap
      sx={{ alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
      <Box sx={{ minWidth: 0, flex: '1 1 220px' }}>
        <Typography component="h1" variant="subtitle1"
          sx={{ fontSize: '1.125rem', fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{title}</Typography>
        {fileName && (
          <Typography variant="caption" color="text.secondary" noWrap title={fileName} sx={{ display: 'block' }}>
            {fileName}
          </Typography>
        )}
      </Box>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
        <Button component={Link} to={backTo} size="small" disabled={saving} startIcon={<ArrowBackRounded />}
          aria-label={vi ? 'Quay lại danh sách mẫu' : 'Back to templates'}>
          {vi ? 'Quay lại' : 'Back'}
        </Button>
        {children}
      </Stack>
    </Stack>
  );
}

interface TemplateEditorProps {
  title: string;
  fileName: string;
  file: Blob;
  backTo: string;
  onSave: (file: Blob) => Promise<void>;
}

function TemplateWordWorkspace({ title, fileName, file, backTo, onSave }: TemplateEditorProps) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const navigate = useNavigate();
  const { editor, ready, saving, error, save, onReady, onEditorError } = useContractWordEditor(
    onSave,
    () => { void navigate(backTo, { replace: true }); },
  );

  return (
    <>
      <TemplateEditorHeader title={title} fileName={fileName} backTo={backTo} saving={saving}>
        <LoadingButton size="small" variant="contained" disableElevation disabled={!ready} loading={saving} onClick={() => void save()}>
          {vi ? 'Lưu bản mới' : 'Save new version'}
        </LoadingButton>
      </TemplateEditorHeader>
      <Stack spacing={1.5}>
        {error && <Alert severity="error">{error}</Alert>}
        <Paper variant="outlined" sx={{
          borderRadius: 2,
          minWidth: 0,
          overflow: 'hidden',
          '& .superdoc-toolbar': { flexWrap: { xs: 'wrap', sm: 'nowrap' } },
          '& .superdoc-toolbar > .button-group': { minWidth: 0, flexWrap: 'wrap' },
          '& .superdoc--contained': {
            justifyContent: 'safe center',
            bgcolor: 'action.hover',
            overflowX: 'auto',
            overflowY: 'hidden',
          },
          '& .presentation-editor__viewport': { marginInline: 'auto' },
        }}>
          <Suspense fallback={<CircularProgress size={24} sx={{ m: 2 }} />}>
            <Editor
              ref={editor}
              document={file}
              mode="editing"
              fitToWidth
              height="max(360px, calc(100dvh - 220px))"
              onReady={onReady}
              onError={onEditorError}
            />
          </Suspense>
        </Paper>
      </Stack>
    </>
  );
}

export default function ContractTemplateEditorPage() {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const { versionId } = useParams();
  const [params] = useSearchParams();
  const type = params.get('type') === 'RECURRING' ? 'RECURRING' : 'ONE_TIME';
  const backTo = getSectionPath('admin', 'contract-templates') + (type === 'RECURRING' ? '?type=RECURRING' : '');
  const starterInput = useLocation().state as { title?: string; notes?: string } | null;
  const starter = starters[type];
  const queryClient = useQueryClient();
  const versions = useQuery({
    queryKey: ['contract-templates', type],
    queryFn: () => contractDocumentApi.list(type),
    enabled: Boolean(versionId),
  });
  const version = versions.data?.find((entry) => entry.id === versionId);
  const fetchError = vi ? 'Không thể mở mẫu hợp đồng.' : 'Could not open the contract template.';
  const document = useQuery({
    queryKey: ['contract-template-editor-file', type, versionId ?? 'starter'],
    enabled: !versionId || Boolean(version),
    queryFn: async () => {
      if (versionId) return contractDocumentApi.templateFile(versionId);
      const response = await fetch(starter.url);
      if (!response.ok) throw new Error(fetchError);
      return response.blob();
    },
  });

  if (document.data && (!versionId || version)) {
    const title = version?.title ?? (starterInput?.title || starter[locale]);
    const notes = version ? version.notes ?? '' : starterInput?.notes ?? '';
    const fileName = version?.fileName ?? starter.fileName;
    return (
      <TemplateWordWorkspace
        key={versionId ?? type}
        title={version ? `v${version.versionNo} · ${title}` : title}
        fileName={fileName}
        file={document.data}
        backTo={backTo}
        onSave={async (file) => {
          await contractDocumentApi.upload({ contractType: type, title, notes, activate: false }, file, fileName);
          await queryClient.invalidateQueries({ queryKey: ['contract-templates', type] });
        }}
      />
    );
  }

  const notFound = Boolean(versionId && versions.data && !version);
  const error = versions.error ?? document.error;
  return (
    <>
      <TemplateEditorHeader title={vi ? 'Chỉnh sửa mẫu hợp đồng' : 'Edit contract template'} backTo={backTo} />
      {error ? (
        <Alert severity="error">{getErrorMessage(error, fetchError)}</Alert>
      ) : notFound ? (
        <Alert severity="warning">{vi ? 'Không tìm thấy phiên bản mẫu.' : 'Template version not found.'}</Alert>
      ) : <CircularProgress size={24} />}
    </>
  );
}
