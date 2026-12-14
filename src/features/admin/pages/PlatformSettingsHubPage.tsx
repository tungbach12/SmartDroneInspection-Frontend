import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Tab, Tabs } from '@mui/material';
import AnalyticsOutlined from '@mui/icons-material/AnalyticsOutlined';
import PermMediaOutlined from '@mui/icons-material/PermMediaOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import StarOutlineRounded from '@mui/icons-material/StarOutlineRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import PlatformFinanceSettingsPage from './PlatformFinanceSettingsPage';
import PlatformOperationsSettingsPage from './PlatformOperationsSettingsPage';
import PlatformMediaSettingsPage from './PlatformMediaSettingsPage';
import PlatformAiSettingsPage from './PlatformAiSettingsPage';
import { RatingCriteriaConfigTab } from '../components/RatingCriteriaConfigTab';

const SETTINGS_TABS = [
  { value: 'finance', label: 'Finance & Commission', icon: <ReceiptLongOutlined fontSize="small" /> },
  { value: 'operations', label: 'Operations & Dispatch', icon: <TuneRounded fontSize="small" /> },
  { value: 'media', label: 'Media & Compression', icon: <PermMediaOutlined fontSize="small" /> },
  { value: 'ai', label: 'AI & Model Performance', icon: <AnalyticsOutlined fontSize="small" /> },
  { value: 'ratings', label: 'Inspector Ratings', icon: <StarOutlineRounded fontSize="small" /> },
] as const;

export type PlatformSettingsTab = (typeof SETTINGS_TABS)[number]['value'];

function resolveTab(value: string | null): PlatformSettingsTab {
  const match = SETTINGS_TABS.find((tab) => tab.value === value);
  return match?.value ?? 'finance';
}

export default function PlatformSettingsHubPage() {
  const { locale, t } = useLocale();
  const vi = locale === 'vi';
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveTab(searchParams.get('tab'));
  const [tabDirty, setTabDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState<PlatformSettingsTab | null>(null);

  const commitTabChange = (value: PlatformSettingsTab) => {
    setTabDirty(false);
    setPendingTab(null);
    setSearchParams(value === 'finance' ? {} : { tab: value });
  };

  const handleTabChange = (value: PlatformSettingsTab) => {
    if (value === activeTab) return;
    if (tabDirty) {
      setPendingTab(value);
      return;
    }
    commitTabChange(value);
  };

  return (
    <Box className="workspace-page workspace-page--platform-settings">
      <PageHeader
        title={t('Platform settings')}
        subtitle={t(
          'Configure settlement rates, dispatch acceptance rules, and AI defect-analysis thresholds in one place.',
        )}
        breadcrumbs={[
          { label: t('Dashboard'), to: '/admin/dashboard' },
          { label: t('Platform settings') },
        ]}
      />

      <Tabs
        value={activeTab}
        onChange={(_, value: PlatformSettingsTab) => handleTabChange(value)}
        variant="scrollable"
        scrollButtons="auto"
        aria-label={t('Platform settings')}
        sx={{
          mb: 2.5,
          borderBottom: 1,
          borderColor: 'divider',
          '& .MuiTab-root': {
            px: { xs: 1.125, md: 1.25 },
            py: 1,
            fontSize: '0.8125rem',
            minHeight: 44,
            minWidth: 0,
            textTransform: 'none',
            fontWeight: 600,
          },
        }}
      >
        {SETTINGS_TABS.map((tab) => (
          <Tab
            key={tab.value}
            value={tab.value}
            icon={tab.icon}
            iconPosition="start"
            label={t(tab.label)}
          />
        ))}
      </Tabs>

      {activeTab === 'finance' && (
        <PlatformFinanceSettingsPage embedded onDirtyChange={setTabDirty} />
      )}
      {activeTab === 'operations' && (
        <PlatformOperationsSettingsPage embedded onDirtyChange={setTabDirty} />
      )}
      {activeTab === 'media' && (
        <PlatformMediaSettingsPage embedded onDirtyChange={setTabDirty} />
      )}
      {activeTab === 'ai' && <PlatformAiSettingsPage embedded />}
      {activeTab === 'ratings' && <RatingCriteriaConfigTab />}

      <ConfirmDialog
        open={pendingTab !== null}
        title={vi ? 'Có thay đổi chưa lưu' : 'Unsaved changes'}
        message={
          vi
            ? 'Bạn có thay đổi chưa lưu trong mục hiện tại. Chuyển tab và hủy chỉnh sửa?'
            : 'You have unsaved edits in this tab. Switch tabs and discard your changes?'
        }
        confirmLabel={vi ? 'Chuyển tab' : 'Discard & switch'}
        cancelLabel={vi ? 'Ở lại' : 'Stay'}
        confirmColor="warning"
        onCancel={() => setPendingTab(null)}
        onConfirm={() => {
          if (pendingTab) commitTabChange(pendingTab);
        }}
      />
    </Box>
  );
}
