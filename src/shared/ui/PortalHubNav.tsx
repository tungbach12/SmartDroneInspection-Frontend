import { Button, Paper, Stack } from '@mui/material';
import { Link, useInRouterContext } from 'react-router-dom';

export interface PortalHubItem {
  key: string;
  label: string;
  to: string;
  active: boolean;
}

export function buildAdminAuditHubItems(
  activeKey: 'activity' | 'gateway' | 'flight-logs',
  t: (key: string) => string,
): PortalHubItem[] {
  return [
    {
      key: 'activity',
      label: t('Activity log'),
      to: '/admin/audit-logs',
      active: activeKey === 'activity',
    },
    {
      key: 'gateway',
      label: t('Gateway audit log'),
      to: '/admin/audit-logs?tab=gateway',
      active: activeKey === 'gateway',
    },
    {
      key: 'flight-logs',
      label: t('Flight logs'),
      to: '/admin/flight-logs',
      active: activeKey === 'flight-logs',
    },
  ];
}

export function buildPartnerHubItems(
  portal: 'admin' | 'manager',
  activeKey: 'directory' | 'inspectors' | 'drones',
  t: (key: string) => string,
): PortalHubItem[] {
  const prefix = portal === 'admin' ? '/admin' : '/manager';
  return [
    {
      key: 'directory',
      label: portal === 'admin' ? t('Platform accounts') : t('Partner inspectors'),
      to: `${prefix}/platform-users`,
      active: activeKey === 'directory',
    },
    {
      key: 'inspectors',
      label: t('Inspector applications'),
      to: `${prefix}/onboarding-reviews`,
      active: activeKey === 'inspectors',
    },
    {
      key: 'drones',
      label: t('Drone registrations'),
      to: `${prefix}/drone-registrations`,
      active: activeKey === 'drones',
    },
  ];
}

/**
 * Clean sibling-page switcher rendered inside consolidated portal hubs (Audit & logs,
 * Partner network, Accounts & partners) so sidebar links stay compact while preserving every
 * direct deep-link route.
 */
export function PortalHubNav({
  items,
  ariaLabel,
}: {
  items: readonly PortalHubItem[];
  ariaLabel: string;
}) {
  const inRouter = useInRouterContext();
  if (!inRouter) {
    return null;
  }

  return (
    <Paper
      component="nav"
      aria-label={ariaLabel}
      variant="outlined"
      sx={{
        p: 0.75,
        mb: 2.5,
        borderRadius: '10px',
        bgcolor: 'background.default',
        boxShadow: 'none',
        display: { xs: 'flex', sm: 'inline-flex' },
        maxWidth: '100%',
        overflowX: { xs: 'visible', sm: 'auto' },
      }}
    >
      <Stack
        direction="row"
        useFlexGap
        sx={{
          alignItems: 'center',
          flexWrap: { xs: 'wrap', sm: 'nowrap' },
          gap: 0.5,
        }}
      >
        {items.map((item) => (
          <Button
            key={item.key}
            component={Link}
            to={item.to}
            size="small"
            variant={item.active ? 'contained' : 'text'}
            color={item.active ? 'primary' : 'inherit'}
            aria-current={item.active ? 'page' : undefined}
            sx={{
              borderRadius: '8px',
              px: 1.5,
              py: 0.625,
              textTransform: 'none',
              fontWeight: item.active ? 650 : 500,
              fontSize: '0.8125rem',
              whiteSpace: 'nowrap',
              boxShadow: 'none',
              color: item.active ? 'primary.contrastText' : 'text.secondary',
              bgcolor: item.active ? 'primary.main' : 'transparent',
              '&:hover': {
                bgcolor: item.active ? 'primary.dark' : 'action.hover',
                color: item.active ? 'primary.contrastText' : 'text.primary',
              },
            }}
          >
            {item.label}
          </Button>
        ))}
      </Stack>
    </Paper>
  );
}
