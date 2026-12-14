import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  Button,
  InputAdornment,
  List,
  MenuItem,
  Pagination,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import DoneAllRounded from '@mui/icons-material/DoneAllRounded';
import FilterListRounded from '@mui/icons-material/FilterListRounded';
import SearchIcon from '@mui/icons-material/Search';
import { getSectionPath, PORTAL_IDS, type PortalId } from '@/app/permissions/accessPolicy';
import { useAuthStore } from '@/features/auth/store/authStore';
import {
  useMarkInspectionMessagesRead,
  useMarkMessagesRead,
  useMarkPartnerMessagesRead,
  useUnreadChatSummary,
} from '@/features/contracts/hooks/useContracts';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { NotificationItemCard } from '../components/NotificationItemCard';
import type { NotificationCategoryFilter } from '../api/notificationApi';
import {
  useMarkAllNotificationsAsRead,
  useMarkNotificationAsRead,
  useNotifications,
  useNotificationUnreadCount,
} from '../hooks/useNotifications';
import {
  buildUnifiedNotificationEntries,
  groupNotificationsByDay,
  type UnifiedNotificationEntry,
} from '../utils/notificationFeed';

const VALID_NOTIFICATION_CATEGORIES = new Set<NotificationCategoryFilter>([
  'ALL',
  'WARNING',
  'MISSION',
  'PAYMENT',
  'MESSAGE',
  'SYSTEM',
]);

export default function NotificationsPage() {
  const { locale, t } = useLocale();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const portal = (location.pathname.split('/').filter(Boolean)[0] ??
    PORTAL_IDS[0]) as PortalId;
  const roles = useAuthStore((state) => state.roles);

  const rawCategory = (searchParams.get('category') ?? '').trim().toUpperCase() as NotificationCategoryFilter;
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<NotificationCategoryFilter>(
    VALID_NOTIFICATION_CATEGORIES.has(rawCategory) ? rawCategory : 'ALL',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const notificationsQuery = useNotifications({
    page,
    pageSize,
    unreadOnly: unreadOnly ? true : undefined,
    ...(categoryFilter !== 'ALL' ? { category: categoryFilter } : {}),
  });
  const { data: unreadCountData } = useNotificationUnreadCount();
  const { items: unreadChatItems, totalUnread: unreadChatCount } = useUnreadChatSummary(portal);
  const markReadMutation = useMarkNotificationAsRead();
  const markAllReadMutation = useMarkAllNotificationsAsRead();
  const markChatReadMutation = useMarkMessagesRead();
  const markInspectionChatReadMutation = useMarkInspectionMessagesRead('');
  const markPartnerChatReadMutation = useMarkPartnerMessagesRead('', '');

  const markChatEntryRead = (entry: UnifiedNotificationEntry) => {
    const channel = entry.chatChannel ?? 'requests';
    if (channel === 'inspections') {
      const inspectionId = entry.chatInspectionId ?? entry.chatRequestId;
      if (inspectionId) {
        markInspectionChatReadMutation.mutate(inspectionId);
      }
      return;
    }
    if (channel === 'partners') {
      if (entry.chatRequestId && entry.chatInspectorId) {
        markPartnerChatReadMutation.mutate({
          requestId: entry.chatRequestId,
          inspectorId: entry.chatInspectorId,
        });
      }
      return;
    }
    if (entry.chatRequestId) {
      markChatReadMutation.mutate(entry.chatRequestId);
    }
  };

  const totalUnread = (unreadCountData?.unreadCount ?? 0) + unreadChatCount;
  const rawItems = useMemo(
    () => notificationsQuery.data?.items ?? [],
    [notificationsQuery.data?.items],
  );
  const totalPages = notificationsQuery.data?.totalPages ?? 1;

  const filteredEntries = useMemo(() => {
    const includeUnreadChat =
      page === 1 && (categoryFilter === 'ALL' || categoryFilter === 'MESSAGE');
    const entries = buildUnifiedNotificationEntries(
      rawItems,
      includeUnreadChat ? unreadChatItems : undefined,
      portal,
      roles,
      unreadOnly,
      locale,
    );
    const byCategory =
      categoryFilter === 'ALL'
        ? entries
        : entries.filter((entry) => entry.category === categoryFilter.toLowerCase());
    const q = searchQuery.trim().toLowerCase();
    if (!q) return byCategory;
    return byCategory.filter(
      (entry) =>
        entry.title.toLowerCase().includes(q) ||
        entry.body.toLowerCase().includes(q),
    );
  }, [rawItems, page, unreadChatItems, portal, roles, unreadOnly, categoryFilter, locale, searchQuery]);

  const dayGroups = useMemo(
    () => groupNotificationsByDay(filteredEntries),
    [filteredEntries],
  );

  const hasUnreadInView = filteredEntries.some((entry) => entry.isUnread);

  const handleEntrySelect = (entry: UnifiedNotificationEntry) => {
    if (entry.kind === 'chat') {
      markChatEntryRead(entry);
    } else if (entry.isUnread) {
      markReadMutation.mutate(entry.id);
    }
    if (entry.safeRoute) {
      navigate(entry.safeRoute);
    }
  };

  const handleMarkAsRead = (entry: UnifiedNotificationEntry) => {
    if (entry.kind === 'notification') {
      markReadMutation.mutate(entry.id);
    }
  };

  const handleMarkAllInViewAsRead = () => {
    if (filteredEntries.some((entry) => entry.kind === 'notification' && entry.isUnread)) {
      markAllReadMutation.mutate();
    }
    for (const entry of filteredEntries) {
      if (!entry.isUnread || entry.kind !== 'chat') continue;
      markChatEntryRead(entry);
    }
  };

  return (
    <Box className="workspace-page workspace-page--notifications">
      <PageHeader
        title={t('Notifications')}
        breadcrumbs={[
          { label: portal === 'admin' ? t('Dashboard') : t('Home'), to: getSectionPath(portal, 'dashboard') },
          { label: t('Notifications') },
        ]}
      />

      <Paper
        variant="outlined"
        sx={{
          overflow: 'hidden',
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: '12px',
          boxShadow: 'none',
        }}
      >
        {/* Toolbar */}
        <Box
          sx={{
            px: { xs: 2, sm: 2.5 },
            pt: 1.5,
            pb: 1.5,
            borderBottom: '1px solid',
            borderColor: 'divider',
            display: 'flex',
            flexDirection: { xs: 'column', lg: 'row' },
            alignItems: { lg: 'center' },
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Tabs
            value={unreadOnly ? 1 : 0}
            onChange={(_e, next) => {
              setUnreadOnly(next === 1);
              setPage(1);
            }}
            sx={{
              minHeight: 40,
              flexShrink: 0,
              '& .MuiTab-root': {
                minHeight: 40,
                py: 0.75,
                px: 1.5,
                fontSize: '0.875rem',
                fontWeight: 600,
                textTransform: 'none',
                whiteSpace: 'nowrap',
              },
            }}
          >
            <Tab label={t('All')} />
            <Tab
              label={
                totalUnread > 0
                  ? `${t('Only unread')} (${totalUnread})`
                  : t('Only unread')
              }
            />
          </Tabs>

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.25}
            useFlexGap
            sx={{
              alignItems: { sm: 'center' },
              flexWrap: { sm: 'wrap', lg: 'nowrap' },
              minWidth: 0,
              width: { xs: '100%', lg: 'auto' },
              flex: { lg: '0 1 auto' },
            }}
          >
            <TextField
              select
              size="small"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as NotificationCategoryFilter);
                setPage(1);
              }}
              slotProps={{
                htmlInput: { 'aria-label': t('Filter notifications') },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <FilterListRounded fontSize="small" sx={{ color: 'text.secondary' }} />
                    </InputAdornment>
                  ),
                },
              }}
              sx={{
                minWidth: { xs: '100%', sm: 145 },
                flexShrink: 0,
                '& .MuiOutlinedInput-root': {
                  height: 40,
                  borderRadius: '8px',
                  fontSize: '0.875rem',
                },
              }}
            >
              <MenuItem value="ALL">{t('All types')}</MenuItem>
              <MenuItem value="WARNING">{t('Alerts')}</MenuItem>
              <MenuItem value="MISSION">{t('Inspections')}</MenuItem>
              <MenuItem value="PAYMENT">{t('Payments')}</MenuItem>
              <MenuItem value="MESSAGE">{t('Messages')}</MenuItem>
            </TextField>

            <TextField
              size="small"
              placeholder={t('Search notifications…')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              slotProps={{
                htmlInput: { 'aria-label': t('Search notifications') },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                    </InputAdornment>
                  ),
                },
              }}
              sx={{
                width: { xs: '100%', sm: 'auto' },
                minWidth: { sm: 130 },
                flex: { sm: '1 1 150px', lg: '1 1 190px', xl: '0 0 250px' },
                '& .MuiOutlinedInput-root': {
                  height: 40,
                  borderRadius: '8px',
                  fontSize: '0.875rem',
                },
              }}
            />

            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={!hasUnreadInView}
              startIcon={<DoneAllRounded fontSize="small" />}
              onClick={handleMarkAllInViewAsRead}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                borderRadius: '8px',
                borderColor: 'divider',
                minHeight: 40,
                px: 1.5,
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {t('Mark all as read')}
            </Button>
          </Stack>
        </Box>

        {/* Feed */}
        <QueryState
          isLoading={notificationsQuery.isLoading}
          error={notificationsQuery.error}
          isEmpty={dayGroups.length === 0}
          onRetry={() => void notificationsQuery.refetch()}
          loadingLabel={t('Loading notifications…')}
          empty={
            <Box sx={{ py: 4, px: 2 }}>
              <EmptyState
                title={t('No notifications')}
                description={t('You have no notifications right now.')}
              />
            </Box>
          }
        >
          <Box>
            {dayGroups.map((group) => (
              <Box key={group.bucket}>
                <Box
                  sx={{
                    px: { xs: 2, sm: 2.5 },
                    py: 1,
                    bgcolor: (theme) =>
                      theme.palette.mode === 'dark'
                        ? 'rgba(255, 255, 255, 0.03)'
                        : '#F9FAFB',
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{
                      fontSize: '0.75rem',
                      fontWeight: 650,
                      letterSpacing: '0.06em',
                      color: 'text.secondary',
                      textTransform: 'uppercase',
                    }}
                  >
                    {t(group.label)}
                  </Typography>
                </Box>
                <List disablePadding>
                  {group.items.map((entry) => (
                    <NotificationItemCard
                      key={entry.id}
                      entry={entry}
                      portal={portal}
                      onSelect={handleEntrySelect}
                      onMarkAsRead={handleMarkAsRead}
                      isMarkingRead={markReadMutation.isPending}
                    />
                  ))}
                </List>
              </Box>
            ))}
          </Box>
        </QueryState>

        {totalPages > 1 && (
          <Box
            sx={{
              px: { xs: 2, sm: 2.5 },
              py: 1.5,
              borderTop: '1px solid',
              borderColor: 'divider',
              display: 'flex',
              justifyContent: 'flex-end',
            }}
          >
            <Pagination
              count={totalPages}
              page={page}
              onChange={(_e, next) => setPage(next)}
              color="primary"
              size="small"
            />
          </Box>
        )}
      </Paper>
    </Box>
  );
}
